import contextlib
import functools
import http.client
import io
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
from unittest import mock

import slots

slots.NOTES = pathlib.Path(os.devnull, "notes")

FILE = """name: probe
on: push
jobs:
  one:
    runs-on: ubuntu-latest
    steps:
      - run: |
          jobs:
            fake: 1
  many:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - run: sleep 1
"""
CALLER = "jobs:\n  call:\n    uses: ./.github/workflows/called.yml\n"


def found(files, branch="probe/x"):
    return slots.problems("a.yml", branch, files.__getitem__)


def run_guard(runs, answer, only=""):
    """Run the guard against a fake GitHub. `answer(url)` returns a file, raises, or returns None for an accepted request."""
    posted = []

    def urlopen(request, timeout):
        url = request if isinstance(request, str) else request.full_url
        if not isinstance(request, str) and request.get_method() == "POST":
            posted.append("/".join(url.split("/")[-2:]))
        body = answer(url)
        if body is None:
            body = json.dumps({"workflow_runs": runs if "status=in_progress" in url else []})
        return io.BytesIO(body.encode())

    environment = {"GITHUB_REPOSITORY": "o/r", "GH_TOKEN": "x", "GITHUB_RUN_ID": "1"}
    output = io.StringIO()
    with mock.patch.object(slots.urllib.request, "urlopen", urlopen), mock.patch.object(slots.time, "sleep"), mock.patch.dict(os.environ, environment), contextlib.redirect_stdout(output):
        code = slots.guard(only)
    return code, posted, output.getvalue()


def run(number, branch="probe/x"):
    return {"id": number, "event": "push", "status": "in_progress", "path": f"{number}.yml", "head_branch": branch, "head_sha": "abc", "html_url": f"https://run/{number}"}


class Guard(unittest.TestCase):
    def files(self, url):
        return FILE if url.endswith(".yml") else None

    def test_guard_starts_for_new_runs_and_reruns(self):
        text = (pathlib.Path(__file__).parent / ".github/workflows/guard.yml").read_text()
        types = re.search(r"types: \[(.*)\]", text)[1].split(", ")
        self.assertLessEqual({"requested", "in_progress"}, set(types))

    def test_cancel_also_ends_jobs_that_always_run(self):
        code, posted, _ = run_guard([run(7)], self.files)
        self.assertEqual((code, posted), (0, ["7/cancel", "7/force-cancel"]))

    def test_run_that_already_ended_is_no_failure(self):
        def answer(url):
            if url.endswith("cancel"):
                raise urllib.error.HTTPError(url, 409, "Conflict", {}, None)
            return self.files(url)

        code, _, output = run_guard([run(7)], answer)
        self.assertEqual((code, "Cancelled" in output), (0, False))

    def test_a_slot_in_an_unknown_form_is_reported_and_runs(self):
        for group in ("slot-linux-${{ github.run_attempt }}", "slot-arm-1", "${{ format('slot-linux-{0}', vars.PLACE) }}"):
            text = f"jobs:\n  a:\n    concurrency:\n      group: {group}\n      queue: max\n    runs-on: ubuntu-latest\n"
            with self.subTest(group):
                code, posted, output = run_guard([run(7)], lambda url: text if url.endswith(".yml") else None)
                self.assertEqual((code, posted), (0, []))
                self.assertIn("does not know", output)

    def test_a_known_slot_that_is_wrong_ends_the_run(self):
        above = slots.COUNT["linux"] + 1
        for group, queue in (("slot-macos-1", "max"), ("slot-check-linux-1", "max"), (f"slot-linux-{above}", "max"), ("slot-linux-1", "single")):
            text = f"jobs:\n  a:\n    concurrency:\n      group: {group}\n      queue: {queue}\n    runs-on: ubuntu-latest\n"
            with self.subTest(group=group, queue=queue):
                self.assertEqual(run_guard([run(7)], lambda url: text if url.endswith(".yml") else None)[1], ["7/cancel", "7/force-cancel"])

    def test_one_job_without_a_slot_ends_a_run_with_an_unknown_form(self):
        text = "jobs:\n  a:\n    concurrency:\n      group: slot-arm-1\n      queue: max\n    runs-on: ubuntu-latest\n  b:\n    runs-on: ubuntu-latest\n"
        self.assertEqual(run_guard([run(7)], lambda url: text if url.endswith(".yml") else None)[1], ["7/cancel", "7/force-cancel"])

    def test_other_branches_are_only_reported(self):
        code, posted, output = run_guard([run(7)], self.files, only="probe/slots-")
        self.assertEqual((code, posted), (0, []))
        self.assertIn("would cancel probe/x", output)

    def test_short_read_error_is_repeated(self):
        errors = {part: [http.client.IncompleteRead(b""), urllib.error.URLError("reset")] for part in (".yml", "status=in_progress")}

        def answer(url):
            for part, waiting in errors.items():
                if part in url and waiting:
                    raise waiting.pop()
            return self.files(url)

        code, posted, _ = run_guard([run(7)], answer)
        self.assertEqual((code, len(posted)), (0, 2))

    def test_unreadable_run_does_not_hide_the_next_one(self):
        def answer(url):
            if "/7.yml" in url:
                raise http.client.IncompleteRead(b"")
            return self.files(url)

        code, posted, _ = run_guard([run(7), run(8)], answer)
        self.assertEqual((code, posted), (1, ["8/cancel", "8/force-cancel"]))

    def test_second_source_answers_while_the_first_is_down(self):
        def answer(url):
            if "raw.githubusercontent.com" in url:
                raise urllib.error.URLError("Backend.max_conn reached")
            return FILE if "/contents/7.yml" in url else None

        code, posted, _ = run_guard([run(7)], answer)
        self.assertEqual((code, posted), (0, ["7/cancel", "7/force-cancel"]))

    def test_run_missing_in_the_status_lists_is_found(self):
        def answer(url):
            if "/actions/runs?" in url:
                listed = [] if "status=" in url else [run(7), {**run(8), "status": "completed"}]
                return json.dumps({"workflow_runs": listed})
            return self.files(url)

        code, posted, _ = run_guard([], answer)
        self.assertEqual((code, posted), (0, ["7/cancel", "7/force-cancel"]))

    def test_unreadable_list_does_not_hide_the_other_runs(self):
        def answer(url):
            if "status=queued" in url:
                raise http.client.IncompleteRead(b"")
            return self.files(url)

        code, posted, _ = run_guard([run(8)], answer)
        self.assertEqual((code, posted), (1, ["8/cancel", "8/force-cancel"]))


def lengths(kind, empty):
    return {kind: [0 if i + 1 in empty else 5 for i in range(slots.COUNT[kind])]}


def tables(text):
    """Return the numbers a matrix job gets, by kind."""
    return {kind: [int(n) for n in many.split(",")] for kind, _, many in slots.SLOT.findall(text) if "," in many}


def singles(text):
    """Return the slot of every job without a matrix."""
    return [f"slot-{kind}-{one or many}" for kind, one, many in slots.SLOT.findall(text) if "," not in many]


class Choice(unittest.TestCase):
    @contextlib.contextmanager
    def gh(self, script):
        with tempfile.TemporaryDirectory() as folder:
            command = pathlib.Path(folder) / "gh"
            command.write_text("#!/bin/bash\n" + script)
            command.chmod(0o755)
            with mock.patch.dict(os.environ, {"PATH": f"{folder}:{os.environ['PATH']}"}), contextlib.redirect_stderr(io.StringIO()):
                yield

    def test_jobs_go_to_the_empty_slots(self):
        text = FILE.replace("[ubuntu-latest, macos-latest]", "[ubuntu-latest, windows-latest]")
        last = slots.COUNT["linux"]
        stamped = slots.stamp(text, "a.yml", "probe/x", slots.Queues(lengths("linux", {1, last - 1, last}), 0))
        single = int(singles(stamped)[0].rsplit("-", 1)[1])
        self.assertEqual({single, *tables(stamped)["linux"][:2]}, {1, last - 1, last})
        self.assertEqual(found({"a.yml": stamped}), [])

    def test_every_system_of_a_matrix_uses_its_empty_slots(self):
        text = "jobs:\n  a:\n    strategy:\n      matrix:\n        part: [1, 2]\n        os:\n          - ubuntu-latest\n          - macos-latest\n    runs-on: ${{ matrix.os }}\n"
        last = slots.COUNT["linux"]
        stamped = slots.stamp(text, "a.yml", "probe/x", slots.Queues(lengths("linux", {last - 1, last}), 0))
        chosen = tables(stamped)
        self.assertEqual({chosen["linux"][0], chosen["linux"][2]}, {last - 1, last})
        self.assertEqual({chosen["macos"][1], chosen["macos"][3]}, set(range(1, slots.COUNT["macos"] + 1)))
        self.assertEqual(found({"a.yml": stamped}), [])

    def test_files_that_a_push_starts_choose_first(self):
        job = "jobs:\n  a:\n    runs-on: ubuntu-latest\n"
        queues = slots.Queues({"linux": [0 if i == 1 else 1 for i in range(slots.COUNT["linux"])]}, 0)
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()), mock.patch.object(slots, "live_queues", return_value=queues):
            files = [pathlib.Path(folder) / name for name in ("a.yml", "b.yml")]
            files[0].write_text("on: workflow_dispatch\n" + job)
            files[1].write_text("on: push\n" + job)
            with mock.patch("sys.argv", ["slots.py", "--write", "--branch", "probe/x", *map(str, files)]):
                self.assertEqual(slots.main(), 0)
            self.assertEqual(singles(files[1].read_text()), ["slot-linux-2"])

    def test_computed_matrix_still_gets_slots(self):
        text = "jobs:\n  a:\n    strategy:\n      matrix: ${{ fromJSON(needs.plan.outputs.cases) }}\n    runs-on: ${{ matrix.os }}\n"
        stamped = slots.stamp(text, "a.yml", "check/x", slots.Queues({}, 3))
        self.assertEqual(found({"a.yml": stamped}, "check/x"), [])

    def github(self, held, lengths=None):
        """Fake the two answers of GitHub. Every call leaves a line in the file `calls`."""
        names = [f"refs/heads/probe/{i}" for i in range(100)] if len(held) > 20 else []
        groups = [{"group_name": name, "last_acquired_at": None} for name in names + held]
        pages = [json.dumps({"total_count": len(groups), "concurrency_groups": groups[i : i + 100]}) for i in (0, 100)]
        single = "".join(f"*/{name}) echo '{{\"total_count\":{length}}}';;\n" for name, length in (lengths or {}).items())
        return f"""echo "$2" >> "$(dirname "$0")/calls"
case $2 in
*page=1) echo '{pages[0]}';;
*page=2) echo '{pages[1]}';;
{single}*) echo '{{"message":"Not Found","status":"404"}}'; exit 1;;
esac"""

    def choose(self, script, kind, jobs, check=False):
        with self.gh(script):
            queues = slots.live_queues(check)
            chosen = [queues.pick(kind) for _ in range(jobs)]
            calls = pathlib.Path(os.environ["PATH"].split(":")[0], "calls").read_text().split()
        return chosen, len(calls)

    def test_enough_empty_slots_need_one_call(self):
        last = slots.COUNT["linux"]
        held = [f"slot-linux-{i}" for i in range(1, last - 1)]
        chosen, calls = self.choose(self.github(held), "linux", 2)
        self.assertEqual((set(chosen), calls), ({last - 1, last}, 1))

    def test_a_matrix_with_enough_empty_slots_needs_one_call(self):
        text = "jobs:\n  a:\n    strategy:\n      matrix:\n        part: [1, 2]\n    runs-on: ubuntu-latest\n"
        last = slots.COUNT["linux"]
        with self.gh(self.github([f"slot-linux-{i}" for i in range(1, last - 1)])):
            stamped = slots.stamp(text, "a.yml", "probe/x", slots.live_queues(False))
            calls = pathlib.Path(os.environ["PATH"].split(":")[0], "calls").read_text().split()
        self.assertEqual((set(tables(stamped)["linux"][:2]), len(calls)), ({last - 1, last}, 1))

    def test_too_few_empty_slots_take_the_shortest_queue(self):
        last = slots.COUNT["linux"]
        lengths = {f"slot-linux-{i}": 1 if i == 2 else 6 for i in range(1, last)}
        chosen, calls = self.choose(self.github(list(lengths), lengths), "linux", 3)
        self.assertEqual((chosen[0], set(chosen[1:]), calls), (last, {2, last}, last))

    def test_slot_that_became_empty_meanwhile_is_used(self):
        last = slots.COUNT["linux"]
        lengths = {f"slot-linux-{i}": 6 for i in range(2, last + 1)}
        chosen, _ = self.choose(self.github(["slot-linux-1", *lengths], lengths), "linux", 1)
        self.assertEqual(chosen, [1])

    def test_second_page_is_read(self):
        kind_slots = [f"slot-{kind}-{i + 1}" for kind, count in slots.COUNT.items() for i in range(count)]
        held = [name for name in kind_slots if name != "slot-linux-2"] + ["other"] * 21
        chosen, calls = self.choose(self.github(held), "linux", 1)
        self.assertEqual((chosen, calls), ([2], 2))

    def test_missing_queue_lengths_do_not_stop_the_command(self):
        held = [f"slot-linux-{i + 1}" for i in range(slots.COUNT["linux"])]
        script = self.github(held).replace('"status":"404"', '"status":"403"')
        chosen, _ = self.choose(script, "linux", slots.COUNT["linux"])
        self.assertEqual(len(set(chosen)), slots.COUNT["linux"])

    def refused(self, runs, text):
        """Answer like GitHub while it refuses the list of slots, with one active run of `text`."""
        names = [{"databaseId": 200 - i, "name": name, "status": status} for i, (name, status) in enumerate(reversed(runs))]
        suites = [
            {"status": "IN_PROGRESS", "workflowRun": {"file": {"path": ".github/workflows/a.yml"}}, "checkRuns": {"nodes": names}},
            {"status": "COMPLETED", "workflowRun": {"file": {"path": ".github/workflows/old.yml"}}, "checkRuns": {"nodes": names}},
            {"status": "QUEUED", "workflowRun": None, "checkRuns": {"nodes": []}},
        ]
        branches = [{"target": {"oid": "0f5e", "checkSuites": {"nodes": suites}}}]
        listed = {"data": {"repository": {"refs": {"pageInfo": {"hasNextPage": False, "endCursor": None}, "nodes": branches}}}}
        files = {"data": {"repository": {"f0": {"text": text}}}}
        return f"""[ "$2" = graphql ] || {{ echo '{{"message":"too many requests","status":"429"}}'; exit 1; }}
case "$4" in
*'refs('*) cat <<'JSON'
{json.dumps(listed)}
JSON
;;
*0f5e:.github/workflows/a.yml*) cat <<'JSON'
{json.dumps(files)}
JSON
;;
*) exit 1;;
esac"""

    def lengths(self, runs, text):
        with self.gh(self.refused(runs, text)):
            queues = slots.live_queues(False)
        return {f"{kind}-{i + 1}": length for kind, found in queues.lengths.items() for i, length in enumerate(found) if length}

    def test_active_runs_tell_the_slots_while_the_list_is_refused(self):
        text = "jobs:\n  a:\n    name: build ${{ matrix.os }}\n    strategy:\n      matrix:\n        os: [windows-latest, macos-latest, ubuntu-latest]\n    concurrency:\n      group: ${{ contains(toJSON(matrix.os), 'macos') && format('slot-macos-{0}', fromJSON('[1,2,1]')[strategy.job-index] || 1) || format('slot-linux-{0}', fromJSON('[4,1,6]')[strategy.job-index] || 1) }}\n      queue: max\n    runs-on: ${{ matrix.os }}\n  b:\n    concurrency:\n      group: slot-linux-9\n      queue: max\n    runs-on: ubuntu-latest\n"
        runs = [("build windows-latest", "IN_PROGRESS"), ("build macos-latest", "QUEUED"), ("build ubuntu-latest", "COMPLETED"), ("b", "PENDING")]
        self.assertEqual(self.lengths(runs, text), {"linux-4": 1, "macos-2": 1, "linux-9": 1})

    def test_unnamed_matrix_jobs_are_found_by_the_name_of_github(self):
        text = "jobs:\n  a:\n    strategy:\n      matrix:\n        part: [1, 2]\n    concurrency:\n      group: ${{ format('slot-linux-{0}', fromJSON('[4,7]')[strategy.job-index] || 1) }}\n      queue: max\n    runs-on: ubuntu-latest\n"
        self.assertEqual(self.lengths([("a (1)", "COMPLETED"), ("a (2)", "IN_PROGRESS")], text), {"linux-7": 1})

    def call(self, script, *arguments):
        """Run the command in a repository with a workflow file. Return the exit code, the output and whether the file stayed as it was."""
        output = io.StringIO()
        with tempfile.TemporaryDirectory() as folder, self.gh(script), contextlib.chdir(folder), mock.patch("sys.argv", ["slots.py", *arguments]), contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            file = pathlib.Path(".github/workflows/a.yml")
            file.parent.mkdir(parents=True)
            file.write_text(FILE)
            try:
                with mock.patch.object(slots, "NOTES", pathlib.Path(folder, "notes")), mock.patch.dict(os.environ, {"T3CODE_THREAD_ID": "mine"}):
                    code = slots.main()
                    self.noted = slots.is_own("probe/x", file.read_text())
            except SystemExit as stop:
                code = stop.code
            return code, output.getvalue(), file.read_text() == FILE

    def test_the_bare_command_prints_the_empty_slots_and_writes_nothing(self):
        last = slots.COUNT["linux"]
        held = [f"slot-linux-{i}" for i in range(1, last - 1)] + [f"slot-macos-{i + 1}" for i in range(slots.COUNT["macos"])]
        code, output, same = self.call(self.github(held))
        self.assertEqual((code, same), (0, True))
        self.assertIn(f"\nlinux: 2 of {last} slots are empty, {last - 1}, {last}\n", output)
        self.assertIn(f"macos: 0 of {slots.COUNT['macos']} slots are empty\n", output)

    def test_the_bare_command_reads_the_active_runs_while_the_list_is_refused(self):
        text = "jobs:\n  a:\n    concurrency:\n      group: slot-macos-1\n      queue: max\n    runs-on: macos-latest\n"
        code, output, _ = self.call(self.refused([("a", "QUEUED")], text))
        self.assertEqual(code, 0)
        self.assertIn(f"macos: {slots.COUNT['macos'] - 1} of ", output)

    def test_writing_slots_notes_the_thread(self):
        self.assertEqual(self.call(self.github([]), "--write", "--branch", "probe/x")[0], 0)
        self.assertTrue(self.noted)
        self.call(self.github([]))
        self.assertFalse(self.noted)

    def test_the_bare_command_fails_without_an_answer(self):
        code, output, _ = self.call("exit 1")
        self.assertEqual(code, 1)
        self.assertNotIn("are empty,", output)

    def test_files_or_a_branch_need_a_word_on_what_to_do(self):
        for arguments in (["--branch", "probe/x"], [".github/workflows/a.yml"]):
            code, output, same = self.call(self.github([]), *arguments)
            self.assertEqual((code, same), (2, True))
            self.assertIn("--write", output)

    def test_command_works_without_an_answer(self):
        for script in ("exit 1", "echo '{\"message\":\"Bad credentials\",\"status\":\"401\"}'; exit 1", "sleep 30"):
            with self.gh(script), mock.patch.object(slots, "PATIENCE", 0.3):
                started = time.monotonic()
                self.assertIsNone(slots.live_queues(True))
                self.assertLess(time.monotonic() - started, 10)
        self.assertEqual(found({"a.yml": slots.stamp(FILE, "a.yml", "probe/x", None)}), [])


GITHUB = """import json, pathlib, sys
folder = pathlib.Path(__file__).parent
state = json.loads((folder / "state").read_text())
words = sys.argv[1:]
writes = words[2] in ("POST", "DELETE") if words[1] == "-X" else False
def jobs(first, status):
    return [{"databaseId": first + i, "name": name, "status": status} for i, name in enumerate(state["names"])]
if writes:
    path = words[3].split("/actions/")[1]
    state["writes"].append(" ".join([words[2], path]))
    values = dict(word.split("=", 1) for word in words[4:] if "=" in word)
    last = path.split("/")[-1]
    refused = state["refused"].get(last, 0)
    if refused:
        state["refused"][last] = refused - 1
        state.update(state["meanwhile"].get(last, {}))
    elif path == "variables":
        if state["variable"]:
            refused = 1
        else:
            state.update(variable=True, value=json.loads(values["value"]))
    elif words[2] == "DELETE":
        state["variable"] = False
    elif last == "cancel":
        state.update({"run": "cancelled"} | state["meanwhile"].get(last, {}))
    elif last == "rerun":
        state["run"] = "again"
    print("{}")
elif "/variables/" in words[1]:
    refused = 0
    print(json.dumps({"value": "{}", "created_at": state["created_at"]} if state["variable"] else {"status": "404"}))
elif "concurrency_groups" in words[1]:
    refused = 0
    print(json.dumps({"total_count": len(state["held"]), "concurrency_groups": [{"group_name": name} for name in state["held"]]}))
elif "resource(" in words[3]:
    refused = 0
    state["looks"] += 1
    if state["run"] == "waits" and state["looks"] >= state["starts_at"]:
        state["run"] = "runs"
    listed = {"waits": jobs(10, "PENDING"), "runs": jobs(10, "PENDING")[1:] + jobs(10, "IN_PROGRESS")[:1], "cancelled": jobs(10, "COMPLETED"), "again": jobs(20, "QUEUED")}[state["run"]]
    ended = state["run"] == "cancelled"
    print(json.dumps({"data": {"resource": {"checkSuite": {"status": "COMPLETED" if ended else "QUEUED", "conclusion": "CANCELLED" if ended else None, "checkRuns": {"nodes": listed}}}}}))
elif "qualifiedName" in words[3]:
    refused = 0
    print(json.dumps({"data": {"repository": {"ref": state["head"] and {"target": {"oid": state["head"]}}}}}))
else:
    refused = 0
    print(json.dumps({"data": {"repository": {"object": {"text": state["text"]}}}}))
(folder / "state").write_text(json.dumps(state))
sys.exit(1 if refused else 0)
"""
RUN = "https://github.com/stickerdaniel/probes-tmp/actions/runs/77"
EMPTY = frozenset({"slot-linux-3", "slot-linux-5", "slot-macos-2"})
SET, CANCEL, RERUN, UNSET = "POST variables", "POST runs/77/cancel", "POST runs/77/rerun", "DELETE variables/MOVED_77"


class Move(unittest.TestCase):
    """A run of FILE with the jobs `one`, `many (ubuntu-latest)` and `many (macos-latest)`, on a GitHub that remembers what it was asked."""

    def move(self, empty=EMPTY, text=None, starts_at=99, refused=None, branch="probe/x", writer="mine", waiter="mine", meanwhile=None, does=slots.move, **given):
        every = [f"slot-{kind}-{i + 1}" for kind, count in slots.COUNT.items() for i in range(count)]
        state = {
            "text": slots.stamp(text or FILE, "a.yml", branch),
            "names": ["one", "many (ubuntu-latest)", "many (macos-latest)"],
            "held": [name for name in every if name not in empty],
            "starts_at": starts_at,
            "refused": refused or {},
            "run": "waits",
            "looks": 0,
            "writes": [],
            "head": "0f5e",
            "variable": False,
            "created_at": "2027-01-02T06:00:00Z",
            "meanwhile": meanwhile or {},
            **given,
        }
        with tempfile.TemporaryDirectory() as name, mock.patch.object(slots, "STEP", 0), mock.patch.object(slots, "PATIENCE", 1):
            folder = pathlib.Path(name)
            (folder / "state").write_text(json.dumps(state))
            (folder / "gh").write_text(f"#!{sys.executable}\n{GITHUB}")
            (folder / "gh").chmod(0o755)
            with mock.patch.object(slots, "NOTES", folder / "notes"), mock.patch.dict(os.environ, {"PATH": f"{folder}:{os.environ['PATH']}"}):
                with mock.patch.dict(os.environ, {"T3CODE_THREAD_ID": writer}):
                    slots.note(branch, state["text"])
                with mock.patch.dict(os.environ, {"T3CODE_THREAD_ID": waiter}):
                    said = does("probe/x" if branch == "probe/other" else branch, RUN, "0f5e", ".github/workflows/a.yml")
            return said, json.loads((folder / "state").read_text())

    def test_a_waiting_run_starts_again_in_empty_slots(self):
        said, state = self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"})
        self.assertIn("started again", said)
        self.assertEqual(state["writes"], [SET, CANCEL, RERUN, UNSET])
        one, many = json.loads(state["value"]["one"]["linux"]), {kind: json.loads(row) for kind, row in state["value"]["many"].items()}
        self.assertEqual(({one[0], many["linux"][0]}, many["macos"][1]), ({3, 5}, 2))

    def test_a_check_run_stays_in_the_slots_for_checks(self):
        others = {f"slot-linux-{i + 1}" for i in range(slots.COUNT["linux"])}
        self.assertEqual(self.move(others | {"slot-check-macos-1"}, branch="check/x")[1]["writes"], [])
        said, state = self.move({"slot-check-linux-2", "slot-check-linux-4", "slot-check-macos-1"}, branch="check/x")
        self.assertIn("started again", said)
        read = {part for part in re.findall(r"\['([\w.-]+)'\]\['([\w-]+)'\]", state["text"])}
        self.assertEqual(read, {(job, kind) for job, rows in state["value"].items() for kind in rows})
        self.assertEqual(read, {("one", "check-linux"), ("many", "check-linux"), ("many", "check-macos")})

    def test_the_run_of_another_lane_is_left_alone(self):
        empty = {"slot-linux-3", "slot-linux-5", "slot-macos-2"}
        for case in ({"writer": "other"}, {"writer": ""}, {"writer": "", "waiter": ""}, {"branch": "probe/other"}):
            with self.subTest(case):
                said, state = self.move(empty, **case)
                self.assertEqual((said, state["writes"]), (None, []))

    def test_a_run_with_a_started_job_is_left_alone(self):
        said, state = self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"}, starts_at=1)
        self.assertEqual((said, state["writes"]), (None, []))

    def test_a_job_that_starts_meanwhile_keeps_its_run(self):
        said, state = self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"}, starts_at=2)
        self.assertEqual((said, state["writes"]), (None, [SET, UNSET]))

    def test_every_job_needs_an_empty_slot(self):
        for empty in ({"slot-linux-3", "slot-macos-2"}, {"slot-linux-3", "slot-linux-5"}, {"slot-linux-3", "slot-linux-5", "slot-check-macos-1"}):
            with self.subTest(sorted(empty)):
                self.assertEqual(self.move(empty)[1]["writes"], [])

    def test_a_run_that_did_not_start_again_is_asked_again(self):
        with mock.patch.object(slots, "PATIENCE", 0.3):
            said, state = self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"}, refused={"rerun": 2})
        self.assertIn("started again", said)
        self.assertEqual(state["writes"], [SET, CANCEL, RERUN, RERUN, RERUN, UNSET])

    def test_a_run_that_never_starts_again_is_named_with_the_command(self):
        with mock.patch.object(slots, "RERUNS", 1):
            said, state = self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"}, refused={"rerun": 9})
        self.assertIn("gh run rerun 77", said)
        self.assertEqual((state["run"], state["variable"]), ("cancelled", True))

    def test_a_refused_cancel_changes_nothing(self):
        said, state = self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"}, refused={"cancel": 1})
        self.assertEqual((said, state["run"], state["writes"]), (None, "waits", [SET, CANCEL, UNSET]))

    def test_a_job_outside_the_file_keeps_the_run(self):
        self.assertEqual(self.move({"slot-linux-3", "slot-linux-5", "slot-macos-2"}, text=FILE.replace("  one:", "  uno:"))[1]["writes"], [])

    def test_a_run_whose_branch_moved_on_stays_cancelled(self):
        for head in ("51ab", None):
            with self.subTest(head):
                said, state = self.move(meanwhile={"cancel": {"head": head}})
                self.assertEqual((said, state["run"], state["writes"]), (None, "cancelled", [SET, CANCEL, UNSET]))

    def test_a_run_that_somebody_else_cancelled_stays_cancelled(self):
        said, state = self.move(refused={"cancel": 1}, meanwhile={"cancel": {"run": "cancelled"}})
        self.assertEqual((said, state["run"], state["writes"]), (None, "cancelled", [SET, CANCEL, UNSET]))

    def test_the_next_look_finishes_a_killed_move(self):
        said, state = self.move(does=slots.finish, run="cancelled", variable=True)
        self.assertIn("started again", said)
        self.assertEqual(state["writes"], [RERUN, UNSET])

    def test_only_a_killed_move_of_this_thread_and_this_commit_starts_again(self):
        for case, writes in (({"variable": False}, []), ({"writer": "other"}, []), ({"run": "waits"}, []), ({"head": "51ab"}, [UNSET])):
            with self.subTest(case):
                said, state = self.move(**{"does": slots.finish, "run": "cancelled", "variable": True, **case})
                self.assertEqual((said, state["writes"]), (None, writes))

    def test_a_variable_left_before_the_cancel_goes_first(self):
        self.assertEqual(self.move(variable=True)[1]["writes"], [SET, UNSET])

    def test_two_processes_never_move_at_once(self):
        code = "import slots, sys\nwith slots.alone() as free:\n    print(free, flush=True)\n    sys.stdin.read()"

        def beside(act, *run):
            with subprocess.Popen([sys.executable, "-B", "-c", code], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env={**os.environ, "SLOT_NOTES": str(slots.NOTES)}) as other:
                self.assertEqual(other.stdout.readline(), "True\n")
                meanwhile = act(*run)
                other.kill()
            return meanwhile, act(*run)

        for act, given in ((slots.move, {}), (slots.finish, {"run": "cancelled", "variable": True})):
            with self.subTest(act.__name__):
                meanwhile, later = self.move(does=functools.partial(beside, act), **given)[0]
                self.assertEqual(meanwhile, None)
                self.assertIn("started again", later)

    def test_a_move_counts_until_its_time_is_over(self):
        ago = lambda seconds: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - seconds))
        for given, expected in (({"variable": True, "created_at": ago(5)}, True), ({"variable": True, "created_at": ago(slots.MOVES_WITHIN + 5)}, False), ({"created_at": ago(5)}, False)):
            with self.subTest(given):
                self.assertEqual(self.move(does=lambda _, url, *__: slots.moves(url), **given)[0], expected)

    def test_a_system_inside_an_entry_of_the_matrix_is_read(self):
        part = lambda *systems: "".join(f'          - {{"title": "t{i}", "os": "{system}", "command": "run [a] {{b}}, c"}}\n' for i, system in enumerate(systems))
        text = lambda *systems: f"on: push\njobs:\n  many:\n    name: ${{{{ matrix.part.title }}}}\n    strategy:\n      matrix:\n        part:\n{part(*systems)}    runs-on: ${{{{ matrix.part.os }}}}\n    steps:\n      - run: ls\n"
        said, state = self.move({"slot-linux-3", "slot-macos-2"}, text=text("macos-15", "ubuntu-latest"), names=["t0", "t1"])
        self.assertIn("started again", said)
        rows = {kind: json.loads(row) for kind, row in state["value"]["many"].items()}
        self.assertEqual((rows["macos"][0], rows["linux"][1]), (2, 3))


class Slots(unittest.TestCase):
    def test_a_slot_that_can_change_is_known(self):
        for job in slots.parse(FILE):
            for check in (False, True):
                with self.subTest(job=job.name, check=check):
                    job.concurrency = {"group": slots.group(job, check, slots.Queues({}, 0).numbers, True), "queue": "max"}
                    self.assertIsNone(slots.problem(job, check))

    def test_stamp_gives_every_job_a_slot_once(self):
        self.assertEqual(len(found({"a.yml": FILE})), 2)
        stamped = slots.stamp(FILE, "a.yml", "probe/x")
        self.assertEqual(found({"a.yml": stamped}), [])
        self.assertEqual(slots.stamp(stamped, "a.yml", "probe/x"), stamped)

    def test_json_workflow_gets_slots(self):
        text = json.dumps({"on": "push", "jobs": {"one": {"runs-on": "macos-latest", "steps": []}}})
        stamped = slots.stamp(text, "a.yml", "probe/x")
        self.assertRegex(" ".join(singles(json.loads(stamped)["jobs"]["one"]["concurrency"]["group"])), r"^slot-macos-\d+$")
        self.assertEqual(found({"a.yml": stamped}), [])

    def test_check_slots_belong_to_check_branches(self):
        stamped = slots.stamp(FILE, "a.yml", "check/x")
        self.assertIn("slot-check-linux-", stamped)
        self.assertEqual(found({"a.yml": stamped}, "check/x"), [])
        self.assertEqual(len(found({"a.yml": stamped}, "probe/x")), 2)

    def test_slot_above_the_limit_is_reported(self):
        stamped = slots.stamp(FILE, "a.yml", "probe/x")
        number = singles(stamped)[0].rsplit("-", 1)[1]
        low, high = f"'[{slots.COUNT['linux']}]'", f"'[{slots.COUNT['linux'] + 1}]'"
        self.assertIn("above the limit", found({"a.yml": stamped.replace(f"'[{number}]'", high)})[0])
        self.assertEqual(found({"a.yml": stamped.replace(f"'[{number}]'", low)}), [])

    def test_slots_written_before_runs_could_move_stay_valid(self):
        text = "jobs:\n  a:\n    concurrency:\n      group: {0}\n      queue: max\n    runs-on: ubuntu-latest\n  b:\n    strategy:\n      matrix:\n        part: [1, 2]\n    concurrency:\n      group: ${{{{ format('slot-linux-{{0}}', fromJSON('[4,7]')[strategy.job-index] || 1) }}}}\n      queue: max\n    runs-on: ubuntu-latest\n"
        self.assertEqual(found({"a.yml": text.format("slot-linux-4")}), [])
        self.assertEqual(len(found({"a.yml": text.format("slot-macos-1")})), 1)

    def test_macos_job_in_a_linux_slot_is_reported(self):
        stamped = slots.stamp(FILE, "a.yml", "probe/x").replace("runs-on: ubuntu-latest", "runs-on: macos-latest")
        self.assertEqual(len(found({"a.yml": stamped})), 1)

    def test_waiting_jobs_must_not_replace_each_other(self):
        stamped = slots.stamp(FILE, "a.yml", "probe/x").replace("queue: max", "queue: single")
        self.assertEqual(len(found({"a.yml": stamped})), 2)

    def test_called_file_is_checked(self):
        files = {"a.yml": CALLER, ".github/workflows/called.yml": FILE}
        self.assertEqual(len(found(files)), 2)
        files[".github/workflows/called.yml"] = slots.stamp(FILE, "called.yml", "probe/x")
        self.assertEqual(found(files), [])
        self.assertEqual(len(found({"a.yml": CALLER.replace("./", "other/repo/") + "\n"})), 1)

    def test_unknown_notation_is_reported(self):
        self.assertIn("cannot be read", found({"a.yml": "on: push\njobs: {one: {runs-on: ubuntu-latest}}\n"})[0])

    def test_alias_as_runs_on_is_refused(self):
        for alias in ("*system", "[self-hosted, *system]"):
            text = FILE.replace("runs-on: ubuntu-latest", f"runs-on: {alias}")
            with self.assertRaises(slots.Unreadable):
                slots.stamp(text, "a.yml", "probe/x")

    def test_guard_file_keeps_its_own_group(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()), contextlib.chdir(folder), mock.patch.object(slots, "live_queues", return_value=None), mock.patch("sys.argv", ["slots.py", "--write", "--branch", "probe/x"]):
            workflows = pathlib.Path(".github/workflows")
            workflows.mkdir(parents=True)
            for name in ("guard.yml", "probe.yml"):
                (workflows / name).write_text(FILE)
            self.assertEqual(slots.main(), 0)
            self.assertEqual((workflows / "guard.yml").read_text(), FILE)
            self.assertIn("slot-linux-", (workflows / "probe.yml").read_text())

    def test_own_job_concurrency_is_refused(self):
        with self.assertRaises(slots.Unreadable):
            slots.stamp(FILE.replace("    runs-on: ubuntu-latest\n", "    concurrency: mine\n    runs-on: ubuntu-latest\n"), "a.yml", "probe/x")


if __name__ == "__main__":
    unittest.main()
