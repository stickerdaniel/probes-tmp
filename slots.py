"""Give every job of a workflow file a slot, so this repository runs at most JOBS jobs at once.

python3 slots.py   print the empty slots, change nothing
python3 slots.py --write [--branch NAME] [FILE...]   write the slots, default: all files in .github/workflows but guard.yml
python3 slots.py --check [--branch NAME] [FILE...]   only report jobs without a slot
python3 slots.py --guard [--only PREFIX]   cancel active runs without slots, runs on main
"""

JOBS = 24
MACOS = 3

CHECK_JOBS = 8
CHECK_MACOS = 1
GUARD_JOBS = 1

import argparse
import concurrent.futures
import contextlib
import datetime
import fcntl
import functools
import hashlib
import http.client
import itertools
import json
import os
import pathlib
import random
import re
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib

COUNT = {
    "macos": MACOS - CHECK_MACOS,
    "linux": JOBS - GUARD_JOBS - MACOS - (CHECK_JOBS - CHECK_MACOS),
    "check-macos": CHECK_MACOS,
    "check-linux": CHECK_JOBS - CHECK_MACOS,
}
if min(COUNT["macos"], COUNT["linux"]) < 1 or min(COUNT.values()) < 0:
    sys.exit(f"slots.py: these numbers leave no slot for some jobs: {COUNT}")

TABLE = 64
GUESS = 4
PATIENCE = 10
STEP = 2
CANCELLED_WITHIN = 60
RERUNS = 6
MOVES_WITHIN = 600
NOTE_DAYS = 7
NOTES = pathlib.Path(os.environ.get("SLOT_NOTES") or pathlib.Path.home() / ".local/state/slots")
ENDING = (signal.SIGTERM, signal.SIGINT, signal.SIGHUP)
KEY = re.compile(r"""^( *)(["']?)([\w.-]+)\2 *:(?: +(.*))?$""")
MOVED = "fromJSON(vars[format('MOVED_{{0}}', github.run_id)] || '{{}}')['{job}']['{kind}'] || "
SLOT = re.compile(r"slot-((?:check-)?(?:linux|macos))-(?:(\d+)|\{0\}', fromJSON\((?:fromJSON\(vars[^|]*\|\| '\{\}'\)\['[\w.-]+'\]\['[\w-]+'\] \|\| )?'\[([\d,]+)\]'\))")
REPOSITORY = "stickerdaniel/probes-tmp"
RAW = "https://raw.githubusercontent.com/stickerdaniel/probes-tmp/main/slots.py"


class Unreadable(Exception):
    pass


NO_ANSWER = (OSError, subprocess.SubprocessError, ValueError, LookupError, AttributeError, TypeError, Unreadable)


class Job:
    def __init__(self, name, runs_on, uses, matrix, concurrency, read_axes=None, title=None):
        self.name = name
        self.title = title
        self.runs_on = runs_on
        self.uses = uses
        self.matrix = matrix
        self.concurrency = concurrency
        self.read_axes = read_axes
        self.insert_at = None
        self.remove = None
        self.indent = 0

    def owns_slot(self):
        return isinstance(self.concurrency, dict) and "slot-" in str(self.concurrency.get("group"))


def scalar(text):
    text = (text or "").strip()
    if text[:1] in ("'", '"') and text[-1:] == text[:1] and len(text) > 1:
        return text[1:-1]
    return re.sub(r"\s+#.*$", "", text)


def blank(line):
    return not line.strip() or line.lstrip().startswith("#")


def children(lines, start, end):
    """Split lines[start:end] into (key, value, first line, end line, indent) at its smallest indent."""
    found = []
    indent = None
    for i in range(start, end):
        line = lines[i]
        if blank(line):
            continue
        depth = len(line) - len(line.lstrip(" "))
        if indent is None:
            indent = depth
        if depth > indent:
            continue
        match = KEY.match(line)
        if depth < indent or not match:
            if depth == indent and line.lstrip().startswith("- ") and found and not found[-1][1]:
                continue
            raise Unreadable(f"line {i + 1} is not a plain `key:` line: {line.strip()[:60]}")
        if found:
            found[-1][3] = i
        found.append([match[3], match[4] or "", i, end, indent])
    return found


def values(text):
    if text.startswith("[") and text.endswith("]") and not re.search(r"[\[{]", text[1:-1]):
        return [scalar(part) for part in text[1:-1].split(",") if part.strip()]
    raise Unreadable(text)


def fields(text):
    with contextlib.suppress(ValueError):
        if isinstance(entry := json.loads(text), dict):
            return entry
    if text.startswith("{") and text.endswith("}") and not re.search(r"[\[{]", text[1:-1]):
        return {scalar(key): scalar(value) for key, _, value in (part.partition(":") for part in text[1:-1].split(",") if part.strip())}
    raise Unreadable(text)


def items(lines, start, end):
    """Read a block list of plain values or of flat `key: value` entries."""
    rows = [line for line in lines[start:end] if not blank(line)]
    indent = min(len(row) - len(row.lstrip(" ")) for row in rows)
    found = []
    for row in rows:
        if row[indent : indent + 2] == "- ":
            found.append([row[indent + 2 :].strip()])
        elif found:
            found[-1].append(row.strip())
        else:
            raise Unreadable(row)
    result = []
    for first, *rest in found:
        if first.startswith("{") and not rest:
            result.append(fields(first))
        elif KEY.match(first):
            result.append({match[3]: scalar(match[4]) for match in map(KEY.match, [first, *rest]) if match})
        elif not rest:
            result.append(scalar(first))
        else:
            raise Unreadable(first)
    return result


def matrix_of(lines, strategy):
    """Return the axes of a matrix, or None when it is computed or written in a way this script does not read."""
    try:
        parts = {part[0]: part for part in children(lines, strategy[2] + 1, strategy[3])}
        _, inline, start, end, _ = parts["matrix"]
        if scalar(inline):
            return None
        return {
            key: values(scalar(value)) if scalar(value) else items(lines, first + 1, stop)
            for key, value, first, stop, _ in children(lines, start + 1, end)
        }
    except (Unreadable, KeyError, ValueError):
        return None


def kinds(runs_on, axes):
    """Return `macos` or `linux` for every job of a matrix in the order of `strategy.job-index`, or None when unknown."""
    key = re.fullmatch(r"\s*\$\{\{\s*matrix\.([\w-]+)(?:\.([\w-]+))?\s*\}\}\s*", runs_on.strip('"'))
    if not isinstance(axes, dict) or "exclude" in axes or (not key and "${{" in runs_on):
        return None
    include = axes.get("include", [])
    lists = {name: value for name, value in axes.items() if name != "include"}
    if not all(isinstance(value, list) for value in [include, *lists.values()]) or not all(isinstance(entry, dict) for entry in include):
        return None
    base = [dict(zip(lists, combination)) for combination in itertools.product(*lists.values())] if lists else []
    jobs = [dict(entry) for entry in base]
    for entry in include:
        same = [i for i, job in enumerate(base) if all(str(entry[name]) == str(job[name]) for name in lists if name in entry)]
        if same and set(entry) - set(lists):
            for i in same:
                jobs[i].update(entry)
        else:
            jobs.append(dict(entry))
    if key and key[2] and not all(isinstance(job.get(key[1]), dict) for job in jobs):
        return None
    labels = [str((job[key[1]] if key[2] else job).get(key[2] or key[1], "")) if key else runs_on for job in jobs]
    return ["macos" if "macos" in label.lower() else "linux" for label in labels] or None


def parse(text):
    if text.lstrip().startswith("{"):
        data = json.loads(text)
        return [
            Job(name, json.dumps(job["runs-on"]) if "runs-on" in job else None, job.get("uses"), "strategy" in job, job.get("concurrency"), functools.partial(job.get("strategy", {}).get, "matrix"), job.get("name"))
            for name, job in data["jobs"].items()
        ]
    lines = text.replace("\r\n", "\n").split("\n")
    top = {key: (value, first, end) for key, value, first, end, _ in children(lines, 0, len(lines))}
    if "jobs" not in top or scalar(top["jobs"][0]):
        raise Unreadable("`jobs:` is missing or not written as a block")
    jobs = []
    for name, value, first, end, _ in children(lines, top["jobs"][1] + 1, top["jobs"][2]):
        if scalar(value):
            raise Unreadable(f"job {name} is not written as a block")
        parts = {part[0]: part for part in children(lines, first + 1, end)}
        if "runs-on" not in parts and "uses" not in parts:
            raise Unreadable(f"job {name} has no `runs-on:` of its own")
        held = None
        if "concurrency" in parts:
            _, inline, start, stop, _ = parts["concurrency"]
            held = {"group": scalar(inline)} if scalar(inline) else {part[0]: scalar(part[1]) for part in children(lines, start + 1, stop)}
        runs_on = None
        if "runs-on" in parts:
            _, inline, start, stop, _ = parts["runs-on"]
            runs_on = "\n".join([scalar(inline)] + [line for line in lines[start + 1 : stop] if not blank(line)])
            if re.search(r"(^|[\s\[,])\*\w", re.sub(r"\$\{\{.*?\}\}", "", runs_on, flags=re.S)):
                raise Unreadable(f"job {name} takes its `runs-on` from a YAML alias, write the label out")
        job = Job(name, runs_on, scalar(parts["uses"][1]) if "uses" in parts else None, "strategy" in parts, held, functools.partial(matrix_of, lines, parts.get("strategy")), scalar(parts["name"][1]) if "name" in parts else None)
        anchor = parts.get("runs-on") or parts["uses"]
        job.insert_at, job.indent = anchor[2], anchor[4]
        if held is not None:
            start, stop = parts["concurrency"][2], parts["concurrency"][3]
            while blank(lines[stop - 1]):
                stop -= 1
            job.remove = (start, stop)
        jobs.append(job)
    return jobs


class Queues:
    """Give each job the slot with the shortest queue. `start` decides between equal ones."""

    def __init__(self, lengths, start):
        self.lengths = {kind: list(lengths.get(kind, [0] * count)) for kind, count in COUNT.items()}
        self.start = start

    def pick(self, kind, lengths=None):
        lengths = self.lengths[kind] if lengths is None else lengths
        chosen = min(range(len(lengths)), key=lambda i: (lengths[i], (i - self.start) % len(lengths)))
        lengths[chosen] += 1
        return chosen + 1

    def numbers(self, kind, job, wanted):
        if not job.matrix:
            return [self.pick(kind)]
        known = kinds(job.runs_on, job.read_axes()) or [wanted] * GUESS
        table = [self.pick(kind) if one == wanted else 1 for one in known[:TABLE]]
        later = list(self.lengths[kind])
        return table + [self.pick(kind, later) for _ in range(TABLE - len(table))]


def slot(wanted, job, check, numbers, movable):
    kind = "check-" + wanted if check and COUNT["check-" + wanted] else wanted
    chosen = numbers(kind, job, wanted)
    if not job.matrix and not movable:
        return f"slot-{kind}-{chosen[0]}", False
    moved = MOVED.format(job=job.name, kind=kind) if movable else ""
    table = f"fromJSON({moved}'[{','.join(map(str, chosen))}]')"
    return f"format('slot-{kind}-{{0}}', {table}[{'strategy.job-index' if job.matrix else 0}] || 1)", True


def group(job, check, numbers, movable=True):
    expressions = re.findall(r"\$\{\{(.*?)\}\}", job.runs_on, re.S)
    outside = re.sub(r"\$\{\{.*?\}\}", "", job.runs_on, flags=re.S)
    if "macos" in outside.lower() or not expressions:
        text, is_expression = slot("macos" if "macos" in outside.lower() else "linux", job, check, numbers, movable)
        return f"${{{{ {text} }}}}" if is_expression else text
    is_macos = " || ".join(f"contains(toJSON({' '.join(e.split())}), 'macos')" for e in expressions)
    if len(expressions) > 1:
        is_macos = f"({is_macos})"
    yes, no = (text if is_expression else f"'{text}'" for text, is_expression in (slot(wanted, job, check, numbers, movable) for wanted in ("macos", "linux")))
    return f"${{{{ {is_macos} && {yes} || {no} }}}}"


def any_number(kind, job, wanted):
    return [1]


def shape(text):
    return re.sub(r"\d+(,\d+)*", "#", text)


class Unclear(str):
    """A reason to report a run and leave it alone."""


def form(text):
    return shape(re.sub(r"\(?contains\(toJSON\(.*?\), 'macos'\)( \|\| contains\(toJSON\(.*?\), 'macos'\))*\)?", "macos", text))


def knows(job):
    """Return whether this script could have written the slot of a job, for any system and any branch."""
    written = {
        form(group(Job(job.name, runs_on, None, matrix, None), check, any_number, movable))
        for runs_on in (job.runs_on, "linux", "macos")
        for matrix in (True, False)
        for check in (True, False)
        for movable in (True, False)
    }
    return form(job.concurrency["group"]) in written


def problem(job, check):
    if job.uses:
        if not job.uses.startswith("./"):
            return "calls a workflow of another repository, whose jobs cannot get a slot"
        return "holds a slot although it only calls another file" if job.owns_slot() else None
    held = job.concurrency
    if not isinstance(held, dict) or not job.owns_slot():
        return "has no slot"
    if not knows(job):
        return Unclear("has a slot in a form that this script does not know")
    if set(held) != {"group", "queue"} or held["queue"] != "max":
        return "needs exactly `group` and `queue: max` under `concurrency`"
    allowed = {shape(group(job, own, any_number, movable)) for own in {False, check} for movable in (True, False)}
    if shape(held["group"]) not in allowed:
        return "has a slot that does not fit its `runs-on` or its branch"
    for kind, one, many in SLOT.findall(held["group"]):
        if not all(1 <= int(n) <= COUNT[kind] for n in (one or many).split(",")):
            return f"has a slot above the limit of {COUNT[kind]} for {kind}"
    return None


def stamp(text, path, branch, queues=None):
    jobs = parse(text)
    check = branch.startswith("check/")
    queues = queues or Queues({}, zlib.crc32(f"{branch}:{path}".encode()))
    wanted = {}
    for job in jobs:
        if job.concurrency is not None and not job.owns_slot():
            raise Unreadable(f"job {job.name} has a `concurrency` of its own. Move it to the top level of the file, a job has room for one group")
        if job.uses and not job.uses.startswith("./"):
            raise Unreadable(f"job {job.name} {problem(job, check)}")
        if not job.uses:
            wanted[job.name] = {"group": group(job, check, queues.numbers), "queue": "max"}
    if text.lstrip().startswith("{"):
        data = json.loads(text)
        for name, job in data["jobs"].items():
            job.pop("concurrency", None)
            if name in wanted:
                job["concurrency"] = wanted[name]
        return json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    newline = "\r\n" if "\r\n" in text else "\n"
    lines = text.replace("\r\n", "\n").split("\n")
    for job in reversed(jobs):
        block = []
        if job.name in wanted:
            pad = " " * job.indent
            block = [f"{pad}concurrency:", f"{pad}  group: {wanted[job.name]['group']}", f"{pad}  queue: max"]
        edits = [(job.insert_at, job.insert_at, block)] + ([(*job.remove, [])] if job.remove else [])
        for start, stop, new in sorted(edits, key=lambda edit: edit[0], reverse=True):
            lines[start:stop] = new
    return newline.join(lines)


def problems(path, branch, read, seen=()):
    try:
        jobs = parse(read(path))
    except (Unreadable, ValueError, KeyError, TypeError, AttributeError) as error:
        return [f"{path}: cannot be read: {error}"]
    found = []
    for job in jobs:
        reason = problem(job, branch.startswith("check/"))
        if reason:
            found.append(type(reason)(f"{path}: job {job.name} {reason}"))
        elif job.uses:
            called = job.uses[2:]
            if called not in seen:
                found += problems(called, branch, read, (*seen, path, called))
    return found


FAILURES = (OSError, http.client.HTTPException)

GITHUB_ACTIONS = 15368
BRANCHES = f"""query($owner: String!, $name: String!, $after: String) {{
  repository(owner: $owner, name: $name) {{
    refs(refPrefix: "refs/heads/", first: 100, after: $after) {{
      pageInfo {{ hasNextPage endCursor }}
      nodes {{ target {{ ... on Commit {{ oid checkSuites(last: 5, filterBy: {{appId: {GITHUB_ACTIONS}}}) {{
        nodes {{ status workflowRun {{ file {{ path }} }} checkRuns(first: 50) {{ nodes {{ databaseId name status }} }} }}
      }} }} }} }}
    }}
  }}
}}"""


def fetch(request, attempts):
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return response.read()
        except FAILURES:
            if attempt == attempts:
                raise
            time.sleep(attempt)


def github(path, method="GET", accept="application/vnd.github+json"):
    request = urllib.request.Request(
        f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/{path}",
        method=method,
        headers={"Authorization": f"Bearer {os.environ['GH_TOKEN']}", "Accept": accept},
    )
    return fetch(request, 3 if method == "GET" else 1)


def file_at(sha, path):
    path = urllib.parse.quote(path)
    try:
        return fetch(f"https://raw.githubusercontent.com/{os.environ['GITHUB_REPOSITORY']}/{sha}/{path}", 2).decode()
    except FAILURES:
        return github(f"contents/{path}?ref={sha}", accept="application/vnd.github.raw+json").decode()


def newest_runs():
    return json.loads(github("actions/runs?per_page=100"))["workflow_runs"]


def runs_with(status):
    page = 1
    while True:
        batch = json.loads(github(f"actions/runs?status={status}&per_page=100&page={page}"))["workflow_runs"]
        yield from batch
        if len(batch) < 100:
            return
        page += 1


def cancel(run):
    accepted = False
    for action in ("cancel", "force-cancel"):
        try:
            github(f"actions/runs/{run['id']}/{action}", "POST")
            accepted = True
        except urllib.error.HTTPError as error:
            if error.code != 409:
                raise
    return accepted


def guard(only):
    failed = False
    runs = {}
    for status in ("newest", "pending", "queued", "in_progress"):
        try:
            for run in newest_runs() if status == "newest" else runs_with(status):
                if run["status"] != "completed":
                    runs[run["id"]] = run
        except FAILURES as error:
            failed = True
            print(f"::error::Runs not listed ({status}): {error!r}")
    for run in runs.values():
        if run["event"] == "workflow_run" or run["path"].startswith("dynamic/") or str(run["id"]) == os.environ.get("GITHUB_RUN_ID"):
            continue
        branch, sha = run["head_branch"] or "", run["head_sha"]
        name = f"{branch} {run['html_url']}"
        try:
            found = problems(run["path"].split("@")[0], branch, lambda path: file_at(sha, path))
            if not found:
                print(f"ok {name}")
            elif all(isinstance(reason, Unclear) for reason in found):
                print(f"::warning title=Left a run alone::{name}: {'; '.join(found)}")
            elif not branch.startswith(only):
                print(f"would cancel {name}: {'; '.join(found)}")
            elif cancel(run):
                print(f"::error title=Cancelled a run without slots::{name}: {'; '.join(found)}. Fix: curl -fsSL {RAW} | python3 - --write, commit, push.")
        except FAILURES as error:
            failed = True
            print(f"::error::{name}: not checked or not cancelled: {error!r}")
    return 1 if failed else 0


def ask(*arguments):
    command = ["gh", "api", *arguments]
    process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        output, _ = process.communicate(timeout=PATIENCE)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.communicate()
        raise
    return json.loads(output)


def groups_at(path):
    return ask(f"repos/{REPOSITORY}/actions/concurrency_groups{path}")


def graphql(query, **variables):
    owner, name = REPOSITORY.split("/")
    fields = [part for key, value in {"owner": owner, "name": name, **variables}.items() for part in ("-f", f"{key}={value}")]
    return ask("graphql", "-f", f"query={query}", *fields)["data"]["repository"]


def active_suites():
    """Yield the commit, the workflow file and the jobs of every active run, in the order of their ids."""
    after = {}
    while True:
        refs = graphql(BRANCHES, **after)["refs"]
        for branch in refs["nodes"]:
            for suite in branch["target"]["checkSuites"]["nodes"]:
                if suite["status"] != "COMPLETED" and suite["workflowRun"]:
                    jobs = sorted(suite["checkRuns"]["nodes"], key=lambda job: job["databaseId"])
                    yield f"{branch['target']['oid']}:{suite['workflowRun']['file']['path']}", jobs
        if not refs["pageInfo"]["hasNextPage"]:
            return
        after = {"after": refs["pageInfo"]["endCursor"]}


def titles(job):
    """Match the names that GitHub gives to the jobs of one entry under `jobs:`."""
    if job.title:
        return re.compile(".*".join(map(re.escape, re.split(r"\$\{\{.*?\}\}", job.title))))
    return re.compile(re.escape(job.name) + (r"( \(.*\))?" if job.matrix else ""))


def slots_in(text, runs):
    """Yield the kind and the number of the slot of every job that has not ended."""
    for job in parse(text):
        if not job.owns_slot():
            continue
        choices = {kind.removeprefix("check-"): (kind, [int(n) for n in (one or many).split(",")]) for kind, one, many in SLOT.findall(job.concurrency["group"])}
        systems = kinds(job.runs_on, job.read_axes()) if job.matrix else None
        for index, run in enumerate(run for run in runs if titles(job).fullmatch(run["name"])):
            system = systems[index] if systems and index < len(systems) else next(iter(choices)) if len(choices) == 1 else "macos" if "macos" in run["name"].lower() else "linux"
            kind, numbers = choices[system]
            if run["status"] != "COMPLETED":
                yield kind, numbers[index] if index < len(numbers) else 1


def empty_places(text, names, empty):
    """Return an empty slot for every job in names, or None when one job finds none or cannot be told from the file."""
    empty = {kind: list(numbers) for kind, numbers in empty.items()}
    chosen, placed = {}, 0
    for job in parse(text):
        found = sum(bool(titles(job).fullmatch(name)) for name in names)
        if not found:
            continue
        if not job.owns_slot() or "MOVED_" not in job.concurrency["group"]:
            return None
        choices = {kind.removeprefix("check-"): kind for kind, _, _ in SLOT.findall(job.concurrency["group"])}
        systems = list(choices) * found if len(choices) == 1 else kinds(job.runs_on, job.read_axes()) if job.matrix else None
        if not systems or len(systems) != found:
            return None
        for index, system in enumerate(systems):
            kind = choices[system]
            if not empty[kind]:
                return None
            chosen.setdefault(job.name, {}).setdefault(kind, [1] * found)[index] = empty[kind].pop()
        placed += found
    return {job: {kind: json.dumps(row) for kind, row in rows.items()} for job, rows in chosen.items()} if placed == len(names) else None


def note_of(branch, text):
    return NOTES / hashlib.sha256(f"{branch}\n{text}".encode()).hexdigest()


def note(branch, text):
    """Remember which thread wrote the slots of a file, so that only this thread moves its run."""
    thread = os.environ.get("T3CODE_THREAD_ID")
    if not thread:
        return
    with contextlib.suppress(OSError):
        NOTES.mkdir(parents=True, exist_ok=True)
        for old in NOTES.iterdir():
            if old.stat().st_mtime < time.time() - NOTE_DAYS * 86400:
                old.unlink(missing_ok=True)
        note_of(branch, text).write_text(thread)


def is_own(branch, text):
    thread = os.environ.get("T3CODE_THREAD_ID")
    try:
        return bool(thread) and note_of(branch, text).read_text() == thread
    except OSError:
        return False


def send(method, path, **fields):
    """Return whether GitHub took the request, or None when it did not say."""
    command = ["gh", "api", "-X", method, f"repos/{REPOSITORY}/actions/{path}", *(part for key, value in fields.items() for part in ("-f", f"{key}={value}"))]
    try:
        return subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=PATIENCE).returncode == 0
    except subprocess.TimeoutExpired:
        return None


def variable_of(run):
    """Return the variable with the new slots of a run, or None when there is none."""
    found = ask(f"repos/{REPOSITORY}/actions/variables/MOVED_{run}")
    return found if "value" in found else None


def moves(url):
    """Tell whether a run is between its old and its new slots. What a move leaves behind counts for MOVES_WITHIN seconds."""
    try:
        variable = variable_of(url.rsplit("/", 1)[1])
        return bool(variable) and time.time() - datetime.datetime.fromisoformat(variable["created_at"]).timestamp() < MOVES_WITHIN
    except NO_ANSWER:
        return True


def state_of(url):
    """Return the conclusion of a run, None while it is active, and the state and the name of its jobs by their id."""
    query = f"{{ resource(url: {json.dumps(url)}) {{ ... on WorkflowRun {{ checkSuite {{ status conclusion checkRuns(first: 100, filterBy: {{checkType: LATEST}}) {{ nodes {{ databaseId name status }} }} }} }} }} }}"
    suite = ask("graphql", "-f", f"query={query}")["data"]["resource"]["checkSuite"]
    return suite["conclusion"] if suite["status"] == "COMPLETED" else None, {job["databaseId"]: (job["status"], job["name"]) for job in suite["checkRuns"]["nodes"]}


def waits_whole(jobs):
    return bool(jobs) and all(status == "PENDING" for status, _ in jobs.values())


def asked_until(url, wanted, seconds):
    """Return the first state of a run that is wanted, or None after this time."""
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        with contextlib.suppress(*NO_ANSWER):
            state = state_of(url)
            if wanted(*state):
                return state
        time.sleep(STEP)
    return None


@contextlib.contextmanager
def alone():
    """Yield whether no other process of this machine moves a run. Its end, also by a kill, lets the next one in."""
    try:
        NOTES.parent.mkdir(parents=True, exist_ok=True)
        file = open(f"{NOTES}.lock", "a")
    except OSError:
        yield False
        return
    with file:
        try:
            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
            return
        yield True


def text_at(commit, path):
    return graphql(f"query($owner: String!, $name: String!) {{ repository(owner: $owner, name: $name) {{ object(expression: {json.dumps(f'{commit}:{path}')}) {{ ... on Blob {{ text }} }} }} }}")["object"]["text"]


def stands_at(branch, commit):
    ref = graphql("query($owner: String!, $name: String!, $ref: String!) { repository(owner: $owner, name: $name) { ref(qualifiedName: $ref) { target { oid } } } }", ref=f"refs/heads/{branch}")["ref"]
    return bool(ref) and ref["target"]["oid"] == commit


def move(branch, url, commit, path):
    """Cancel a run of this thread whose jobs all wait for a slot and start it again in empty slots. Return what happened, or None when the run stays."""
    run = url.rsplit("/", 1)[1]
    with alone() as free, contextlib.suppress(*NO_ANSWER):
        if not free:
            return None
        _, jobs = state_of(url)
        text = text_at(commit, path) if waits_whole(jobs) else None
        if not text or not is_own(branch, text):
            return None
        held = held_groups()
        empty = {kind: [i + 1 for i in range(count) if f"slot-{kind}-{i + 1}" not in held] for kind, count in COUNT.items()}
        for numbers in empty.values():
            random.shuffle(numbers)
        chosen = empty_places(text, [name for _, name in jobs.values()], empty)
        if chosen:
            with unstopped():
                return replace(branch, url, commit, run, jobs, chosen)
    return None


def finish(branch, url, commit, path):
    """Start a cancelled run of this thread again when a move was killed after its cancel. Return what happened, or None when no move is left."""
    run = url.rsplit("/", 1)[1]
    with alone() as free, contextlib.suppress(*NO_ANSWER):
        if free and variable_of(run) and is_own(branch, text_at(commit, path)):
            conclusion, jobs = state_of(url)
            if conclusion == "CANCELLED":
                with unstopped():
                    return start_again(branch, url, commit, run, jobs)
    return None


@contextlib.contextmanager
def unstopped():
    signal.pthread_sigmask(signal.SIG_BLOCK, ENDING)
    try:
        yield
    finally:
        signal.pthread_sigmask(signal.SIG_UNBLOCK, ENDING)


def replace(branch, url, commit, run, jobs, chosen):
    begun = False
    try:
        if send("POST", "variables", name=f"MOVED_{run}", value=json.dumps(chosen)) and waits_whole(state_of(url)[1]):
            begun = send("POST", f"runs/{run}/cancel") is not False
    finally:
        if not begun:
            send("DELETE", f"variables/MOVED_{run}")
    return start_again(branch, url, commit, run, jobs) if begun else None


def start_again(branch, url, commit, run, old):
    """Start a run that this script cancelled, unless its branch has moved on. The variable stays until that is settled, for finish()."""
    ended = asked_until(url, lambda conclusion, _: conclusion, CANCELLED_WITHIN)
    if not ended:
        return f"{url} was asked to end and has not ended yet"
    said = None
    for _ in range(RERUNS):
        if ended[0] != "CANCELLED" or not stands_at(branch, commit):
            break
        send("POST", f"runs/{run}/rerun")
        if asked_until(url, lambda conclusion, jobs: jobs and not set(jobs) & set(old), PATIENCE):
            said = f"{url} waited for a slot and started again in an empty one"
            break
    else:
        return f"{url} is cancelled and did not start again: gh run rerun {run} --repo {REPOSITORY}"
    send("DELETE", f"variables/MOVED_{run}")
    return said


def queues_of_active_runs():
    """Count the jobs in every slot from the active runs and their workflow files."""
    suites = list(active_suites())
    lengths = {kind: [0] * count for kind, count in COUNT.items()}
    if suites:
        files = " ".join(f"f{i}: object(expression: {json.dumps(place)}) {{ ... on Blob {{ text }} }}" for i, (place, _) in enumerate(suites))
        texts = graphql(f"query($owner: String!, $name: String!) {{ repository(owner: $owner, name: $name) {{ {files} }} }}")
        for i, (_, runs) in enumerate(suites):
            for kind, number in slots_in(texts[f"f{i}"]["text"], runs):
                lengths[kind][number - 1] += 1
    return lengths


def queue_length(name):
    answer = groups_at(f"/{name}")
    return 0 if answer.get("status") == "404" else answer["total_count"]


def held_groups():
    """Return the names of the groups that a running or a waiting job holds."""
    held, page = set(), 1
    while True:
        answer = groups_at(f"?per_page=100&page={page}")
        held.update(entry["group_name"] for entry in answer["concurrency_groups"])
        if page * 100 >= answer["total_count"]:
            return held
        page += 1


def empty_slots():
    """Return the numbers of the empty slots of every kind. Raise one of NO_ANSWER when GitHub does not say."""
    try:
        held = held_groups()
    except NO_ANSWER:
        return {kind: [i + 1 for i, length in enumerate(lengths) if not length] for kind, lengths in queues_of_active_runs().items()}
    return {kind: [i + 1 for i in range(count) if f"slot-{kind}-{i + 1}" not in held] for kind, count in COUNT.items()}


def show():
    try:
        empty = empty_slots()
    except NO_ANSWER:
        print("slots.py: GitHub did not say which slots are empty", file=sys.stderr)
        return 1
    for kind, numbers in empty.items():
        print(f"{kind}: {len(numbers)} of {COUNT[kind]} slots are empty" + (f", {', '.join(map(str, numbers))}" if numbers else ""))
    print("No file changed. --write gives the jobs of your workflow files their slots.")
    return 0


def live_queues(check):
    """Ask GitHub which slots are held, or return None without an answer. Ask for the queues of a kind only once it has no empty slot left."""
    asked = [kind for kind in COUNT if kind.startswith("check-") == check]
    try:
        held = held_groups()
    except NO_ANSWER:
        try:
            return Queues(queues_of_active_runs(), random.randrange(1000))
        except NO_ANSWER:
            print("slots.py: GitHub did not say which slots are empty, chosen without it", file=sys.stderr)
            return None
    unmeasured = {kind: [i for i in range(COUNT[kind]) if f"slot-{kind}-{i + 1}" in held] for kind in asked}

    class LiveQueues(Queues):
        def pick(self, kind, lengths=None):
            if lengths is None and 0 not in self.lengths[kind] and unmeasured.get(kind):
                slots = unmeasured.pop(kind)
                try:
                    with concurrent.futures.ThreadPoolExecutor(8) as pool:
                        measured = list(pool.map(lambda i: queue_length(f"slot-{kind}-{i + 1}"), slots))
                except NO_ANSWER:
                    print(f"slots.py: GitHub did not say how long the queues for {kind} are", file=sys.stderr)
                else:
                    for i, length in zip(slots, measured):
                        self.lengths[kind][i] = length
            return super().pick(kind, lengths)

    return LiveQueues({kind: [int(i in slots) for i in range(COUNT[kind])] for kind, slots in unmeasured.items()}, random.randrange(1000))


def waits_for_a_person(path):
    """Tell files that no push starts, so that they choose their slots last."""
    file = pathlib.Path(path)
    return file.is_file() and not re.search(rb"\b(push|pull_request)\b", file.read_bytes())


def current_branch():
    result = subprocess.run(["git", "branch", "--show-current"], stdout=subprocess.PIPE, text=True)
    return result.stdout.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("files", nargs="*")
    parser.add_argument("--branch")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--write", action="store_true")
    action.add_argument("--check", action="store_true")
    action.add_argument("--guard", action="store_true")
    parser.add_argument("--only", default="")
    options = parser.parse_args()
    if options.guard:
        return guard(options.only)
    if not options.write and not options.check:
        if options.files or options.branch:
            parser.error("say --write to give the jobs their slots, or --check to report the jobs without one")
        return show()
    branch = options.branch or current_branch()
    files = options.files or sorted(str(p) for p in pathlib.Path(".github/workflows").glob("*.y*ml") if p.name != "guard.yml")
    if not files:
        print("slots.py: no workflow file found, start it in the root of the checkout", file=sys.stderr)
        return 1
    failed = False
    queues = None if options.check else live_queues(branch.startswith("check/"))
    for path in sorted(files, key=waits_for_a_person):
        file = pathlib.Path(path)
        if not options.check:
            try:
                text = file.read_bytes().decode()
                new = stamp(text, path, branch, queues)
                if new != text:
                    file.write_bytes(new.encode())
                note(branch, new)
            except (Unreadable, ValueError, KeyError) as error:
                print(f"{path}: not changed: {error}", file=sys.stderr)
                failed = True
                continue
        found = problems(path, branch, lambda name: pathlib.Path(name).read_text(encoding="utf-8"))
        failed = failed or bool(found)
        print("\n".join(found) if found else f"{path}: every job has a slot")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
