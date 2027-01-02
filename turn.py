"""Take turns with the whole suites on one machine: one suite at a time.

python3 turn.py enter BRANCH HEAD LANE [--release] [--note TEXT]
python3 turn.py take BRANCH [--now]
python3 turn.py back BRANCH
python3 turn.py show

enter  puts a row at the end of the line. A second enter for a waiting branch changes its row and keeps its place.
take   waits for the turn and exits 0 with it. Push the branch then. --now asks once and exits 1 without the turn.
back   ends a row by hand. A row whose run on GitHub has ended ends by itself.
show   prints the open rows, first the one that runs, then the others in their order.

BRANCH  the branch of stickerdaniel/probes-tmp that the suite is pushed to
HEAD    the commit under test
LANE    who runs the suite

A row is waiting, running or done. Rows with --release go first, then the oldest row.
A waiting row is ready while its take runs. A row without a running take is passed over and keeps its place.
A turn without a run on GitHub after 20 minutes goes back to waiting.
"""

import argparse
import contextlib
import datetime
import fcntl
import json
import os
import pathlib
import subprocess
import sys
import time

import slots

HOME = "stickerdaniel/probes-tmp"
FOLDER = pathlib.Path(os.environ.get("SUITE_TURN") or pathlib.Path.home() / ".local/state/suite-turn")
POLL = 10
ASK = 60
START = 20 * 60
SKEW = 60
KEPT = 50
GONE = {"status": "COMPLETED", "conclusion": "DELETED"}


class Refused(Exception):
    pass


@contextlib.contextmanager
def locked():
    FOLDER.mkdir(parents=True, exist_ok=True)
    with open(FOLDER / "rows.lock", "a") as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        yield


def stand(file):
    try:
        fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except BlockingIOError:
        return False


def load():
    try:
        return json.loads((FOLDER / "rows.json").read_text())
    except FileNotFoundError:
        return []


def save(rows):
    done = [row for row in rows if row["state"] == "done"]
    kept = [row for row in rows if row["state"] != "done" or row in done[-KEPT:]]
    fresh = FOLDER / "rows.json.new"
    fresh.write_text(json.dumps(kept, indent=2) + "\n")
    fresh.replace(FOLDER / "rows.json")


def one(rows, state, branch=None):
    return next((row for row in rows if row["state"] == state and branch in (None, row["branch"])), None)


def line(rows):
    return sorted((row for row in rows if row["state"] == "waiting"), key=lambda row: not row["release"])


def place(branch):
    return FOLDER / f"take-{branch.replace('/', '%')}.lock"


def ready(row):
    with open(place(row["branch"]), "a") as file:
        return not stand(file)


def runs_of(row):
    owner, name = HOME.split("/")
    suite = "status conclusion createdAt workflowRun { url }"
    known = " ".join(f'r{index}: resource(url: {json.dumps(url)}) {{ ... on WorkflowRun {{ checkSuite {{ {suite} }} }} }}' for index, url in enumerate(row["runs"]))
    query = f"query($branch: String!) {{ {known} repository(owner: \"{owner}\", name: \"{name}\") {{ ref(qualifiedName: $branch) {{ target {{ ... on Commit {{ checkSuites(first: 50) {{ nodes {{ {suite} }} }} }} }} }} }} }}"
    try:
        done = subprocess.run(["gh", "api", "graphql", "-f", f"query={query}", "-f", f"branch=refs/heads/{row['branch']}"], capture_output=True, text=True, timeout=30)
        data = json.loads(done.stdout)["data"]
        ref = data["repository"]["ref"]
        found = {suite["workflowRun"]["url"]: suite for suite in (ref["target"]["checkSuites"]["nodes"] if ref else []) if suite["workflowRun"] and own(suite, row)}
        return found | {url: data[f"r{index}"]["checkSuite"] if data[f"r{index}"] else GONE for index, url in enumerate(row["runs"])}
    except (OSError, subprocess.TimeoutExpired, ValueError, KeyError, TypeError):
        return None


def own(suite, row):
    created = datetime.datetime.fromisoformat(suite["createdAt"]).timestamp()
    return suite["status"] != "COMPLETED" or created >= row["taken"] - SKEW


def settle(force=False):
    with locked():
        rows = load()
        row = one(rows, "running")
        if row is None or (not force and time.time() - row["asked"] < ASK):
            return
        row["asked"] = time.time()
        save(rows)
    runs = runs_of(row)
    if runs and any(run["conclusion"] == "CANCELLED" for run in runs.values()):
        runs = None if any(slots.moves(url) for url in runs) else runs_of(row)
    if runs is None:
        return
    with locked():
        rows = load()
        now = one(rows, "running", row["branch"])
        if now is None or now["taken"] != row["taken"]:
            return
        now["runs"] = list(runs)
        if runs and all(run["status"] == "COMPLETED" for run in runs.values()):
            now.update(state="done", result=", ".join(sorted({run["conclusion"].lower() for run in runs.values()})))
        elif not runs and time.time() - now["taken"] > START:
            now.update(state="waiting", taken=0, note="the turn ended without a run")
        save(rows)


def enter(branch, head, lane, release=False, note=""):
    with locked():
        rows = load()
        row = one(rows, "waiting", branch)
        if row is None:
            row = {"branch": branch, "state": "waiting", "entered": time.time(), "taken": 0, "asked": 0, "runs": [], "result": ""}
            rows.append(row)
        row.update(head=head, lane=lane, release=release, note=note)
        save(rows)
        return line(rows).index(row) + 1


def attempt(branch):
    settle()
    with locked():
        rows = load()
        row = one(rows, "waiting", branch)
        running = one(rows, "running")
        if row is None and running and running["branch"] == branch and not running["runs"]:
            return None
        if row is None:
            raise Refused(f"{branch} has no waiting row. Enter it first.")
        if running:
            return f"{running['lane']} runs {running['branch']}"
        first = next(other for other in line(rows) if other is row or ready(other))
        if first is not row:
            return f"{first['lane']} is next with {first['branch']}"
        row.update(state="running", taken=time.time(), asked=0, runs=[], note="")
        save(rows)
        return None


def take(branch, now=False):
    if now:
        return attempt(branch)
    with locked():
        file = open(place(branch), "a")
        if not stand(file):
            file.close()
            raise Refused(f"Another take waits for {branch} already.")
    with file:
        while attempt(branch):
            time.sleep(POLL)
    return None


def back(branch):
    settle(force=True)
    with locked():
        rows = load()
        row = one(rows, "running", branch) or one(rows, "waiting", branch)
        if row is None:
            return f"{branch} has no open row"
        if row["state"] == "running" and row["runs"]:
            raise Refused(f"The run of {branch} has not ended: {' '.join(row['runs'])}")
        row.update(state="done", result="given back")
        save(rows)
        return f"{branch} is done"


def stamp(seconds):
    return datetime.datetime.fromtimestamp(seconds, datetime.timezone.utc).strftime("%m-%d %H:%MZ")


def show():
    settle(force=True)
    with locked():
        rows = load()
        running = one(rows, "running")
        waiting = [(row, ready(row)) for row in line(rows)]
    lines = [f"running  {running['lane']}  {running['branch']}  {running['head'][:12]}  since {stamp(running['taken'])}  {' '.join(running['runs']) or 'no run yet'}"] if running else ["running  nobody, the turn is free"]
    for row, stands in waiting:
        words = ["ready" if stands else "passed over, no take runs", "release" if row["release"] else "", row["note"]]
        lines.append(f"waiting  {row['lane']}  {row['branch']}  {row['head'][:12]}  since {stamp(row['entered'])}  {', '.join(word for word in words if word)}")
    last = next((row for row in sorted(rows, key=lambda row: -row["taken"]) if row["state"] == "done"), None)
    if last:
        lines.append(f"done     {last['lane']}  {last['branch']}  {last['head'][:12]}  {last['result']}")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    entering = commands.add_parser("enter")
    for word in ("branch", "head", "lane"):
        entering.add_argument(word)
    entering.add_argument("--release", action="store_true")
    entering.add_argument("--note", default="")
    taking = commands.add_parser("take")
    taking.add_argument("branch")
    taking.add_argument("--now", action="store_true")
    commands.add_parser("back").add_argument("branch")
    commands.add_parser("show")
    options = parser.parse_args()
    try:
        if options.command == "enter":
            print(f"{options.branch} waits at place {enter(options.branch, options.head, options.lane, options.release, options.note)}")
        elif options.command == "take":
            reason = take(options.branch, options.now)
            if reason:
                sys.exit(f"turn.py: no turn, {reason}")
            print(f"{options.branch} has the turn. Push it within {START // 60} minutes.")
        elif options.command == "back":
            print(back(options.branch))
        else:
            print(show())
    except Refused as error:
        sys.exit(f"turn.py: {error}")


if __name__ == "__main__":
    main()
