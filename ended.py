"""Wait until the runs on branches of this repository have ended, with one GraphQL query a minute for all of them.

python3 ended.py BRANCH... [--red] [--once] [--repo OWNER/NAME]

BRANCH   a whole branch name, or the NAME of a suite.py run
--red    ends at the first red job, while others still run
--once   prints the state and ends

It prints each job that is red or still open, then one line per run. It ends with 0 when every run is green, 1 when one is red,
2 when a branch is missing or got no run within five minutes, 3 when --once finds an open run.
It asks for the newest commit of a branch each time, so a new push is waited for as well.
A run here that your own thread pushed, and whose jobs all wait for a slot at two looks in a row, starts again in empty slots, once there is one for each job.
It keeps its number. It is cancelled for about ten seconds, so a cancelled run or job counts as red at the second look, and only when no move is under way.
When such a move was killed, the next ended.py of your thread finishes it.
"""

import argparse
import json
import subprocess
import sys
import time

import slots

HOME = "stickerdaniel/probes-tmp"
ACTIONS = 15368
GREEN = ("SUCCESS", "SKIPPED", "NEUTRAL")
ROW = "checkSuites(first: 20, filterBy: {appId: %d}) { nodes { status conclusion workflowRun { url file { path } } checkRuns(first: 100, filterBy: {checkType: LATEST}) { nodes { name status conclusion } } } }" % ACTIONS


def whole(name):
    return name if "/" in name else f"probe/ownmcp-suite-{name}"


def query(repo, branches):
    owner, name = repo.split("/")
    refs = " ".join(f"r{index}: ref(qualifiedName: {json.dumps('refs/heads/' + branch)}) {{ target {{ ... on Commit {{ oid {ROW} }} }} }}" for index, branch in enumerate(branches))
    return f"{{ repository(owner: {json.dumps(owner)}, name: {json.dumps(name)}) {{ {refs} }} }}"


def ask(repo, branches):
    done = subprocess.run(["gh", "api", "graphql", "-f", f"query={query(repo, branches)}"], capture_output=True, text=True, timeout=60)
    try:
        answer = json.loads(done.stdout)["data"]["repository"]
        return [answer[f"r{index}"] for index in range(len(branches))]
    except (ValueError, LookupError, TypeError):
        raise OSError((done.stderr or done.stdout).strip()[:200]) from None


def judge(ref):
    """Return the state of a branch, missing, none, open, red or green, and its lines."""
    if ref is None:
        return "missing", []
    runs = [suite for suite in ref["target"]["checkSuites"]["nodes"] if suite["workflowRun"]]
    if not runs:
        return "none", []
    jobs = [(job["name"], job["conclusion"] or job["status"]) for run in runs for job in run["checkRuns"]["nodes"]]
    red = [job for job in jobs if job[1] not in GREEN and job[1] not in ("QUEUED", "IN_PROGRESS", "PENDING", "WAITING", "REQUESTED")]
    unfinished = [run for run in runs if run["status"] != "COMPLETED"]
    lines = [f"  {state} {name}" for name, state in jobs if state not in GREEN]
    lines += [f"  {run['conclusion'] or run['status']} {run['workflowRun']['url']}" for run in runs]
    if unfinished:
        return ("open and red" if red else "open"), lines
    return ("green" if all(run["conclusion"] in GREEN for run in runs) else "red"), lines


def runs_of(branches, refs, wanted):
    """Return the branch, the address, the commit and the file of the runs that are wanted."""
    return {
        (branch, suite["workflowRun"]["url"], ref["target"]["oid"], (suite["workflowRun"]["file"] or {}).get("path"))
        for branch, ref in zip(branches, refs) if ref
        for suite in ref["target"]["checkSuites"]["nodes"] if suite["workflowRun"] and wanted(suite)
    }


def waits(suite):
    jobs = suite["checkRuns"]["nodes"]
    return suite["status"] != "COMPLETED" and bool(jobs) and all(job["status"] == "PENDING" for job in jobs)


def cancelled(suite):
    return suite["conclusion"] == "CANCELLED" or any(job["conclusion"] == "CANCELLED" for job in suite["checkRuns"]["nodes"])


def is_between_slots(before, now):
    """Finish what is left of a killed move. Tell whether a cancelled run can still start again."""
    finished = [said for said in (slots.finish(*run) for run in sorted(before & now)) if said]
    print(*finished, sep="\n", end="\n" if finished else "", flush=True)
    return bool(finished) or any(slots.moves(url) for _, url, *_ in now)


def ends(states, tries, red=False):
    """Return the exit code, or None to go on. tries counts the answers without a run for a branch."""
    if "missing" in states or ("none" in states and tries >= 5):
        return 2
    if red and any(state.endswith("red") for state in states):
        return 1
    if any(state == "none" or state.startswith("open") for state in states):
        return None
    return 1 if "red" in states else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("branches", nargs="+")
    parser.add_argument("--red", action="store_true")
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--repo", default=HOME)
    options = parser.parse_args()
    branches = [whole(name) for name in options.branches]
    tries, waiting, ended = 0, set(), set()
    while True:
        try:
            refs = ask(options.repo, branches)
            found = [judge(ref) for ref in refs]
        except (OSError, subprocess.SubprocessError) as error:
            print(f"ended.py: GitHub gave no answer, asking again: {error}", file=sys.stderr)
            if options.once:
                sys.exit(2)
            time.sleep(60)
            continue
        states = [state for state, _ in found]
        tries = tries + 1 if "none" in states else 0
        code = ends(states, tries, options.red)
        before, ended = ended, runs_of(branches, refs, cancelled)
        if code == 1 and not options.once and ended and (ended - before or options.repo == HOME and is_between_slots(before, ended)):
            time.sleep(60)
            continue
        if code is not None or options.once:
            for branch, (state, lines) in zip(branches, found):
                print(f"{state} {branch}", *lines, sep="\n")
            sys.exit(3 if code is None else code)
        before, waiting = waiting, runs_of(branches, refs, waits)
        for run in sorted(before & waiting) if options.repo == HOME else []:
            moved = slots.move(*run)
            if moved:
                print(moved, flush=True)
        time.sleep(60)


if __name__ == "__main__":
    main()
