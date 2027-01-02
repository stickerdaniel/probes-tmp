"""Wait until the runs on branches of this repository have ended, with one GraphQL query a minute for all of them.

python3 ended.py BRANCH... [--red] [--once] [--repo OWNER/NAME]

BRANCH   a whole branch name, or the NAME of a suite.py run
--red    ends at the first red job, while others still run
--once   prints the state and ends

It prints each job that is red or still open, then one line per run. It ends with 0 when every run is green, 1 when one is red,
2 when a branch is missing or got no run within five minutes, 3 when --once finds an open run.
It asks for the newest commit of a branch each time, so a new push is waited for as well. REST reads: none.
All projects of the account share 5,000 queries an hour. With fewer than 1,000 left it asks every five minutes.
"""

import argparse
import json
import subprocess
import sys
import time

HOME = "stickerdaniel/probes-tmp"
ACTIONS = 15368
RESERVE = 1000
GREEN = ("SUCCESS", "SKIPPED", "NEUTRAL")
ROW = "checkSuites(first: 20, filterBy: {appId: %d}) { nodes { status conclusion workflowRun { url } checkRuns(first: 100, filterBy: {checkType: LATEST}) { nodes { name status conclusion } } } }" % ACTIONS


def whole(name):
    return name if "/" in name else f"probe/ownmcp-suite-{name}"


def query(repo, branches):
    owner, name = repo.split("/")
    refs = " ".join(f"r{index}: ref(qualifiedName: {json.dumps('refs/heads/' + branch)}) {{ target {{ ... on Commit {{ {ROW} }} }} }}" for index, branch in enumerate(branches))
    return f"{{ repository(owner: {json.dumps(owner)}, name: {json.dumps(name)}) {{ {refs} }} rateLimit {{ remaining }} }}"


def pause(left):
    """Return the seconds until the next question."""
    return 300 if left < RESERVE else 60


class Spent(OSError):
    pass


def ask(repo, branches):
    """Return the branches and how many queries the account has left."""
    done = subprocess.run(["gh", "api", "graphql", "-f", f"query={query(repo, branches)}"], capture_output=True, text=True, timeout=60)
    try:
        data = json.loads(done.stdout)["data"]
        return [data["repository"][f"r{index}"] for index in range(len(branches))], data["rateLimit"]["remaining"]
    except (ValueError, LookupError, TypeError):
        raise (Spent if "RATE_LIMIT" in done.stdout else OSError)((done.stderr or done.stdout).strip()[:200]) from None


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


def ends(states, tries, red=False):
    """Return the exit code, or None to go on. tries counts the minutes without a run for a branch."""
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
    tries, wait = 0, 60
    while True:
        try:
            refs, left = ask(options.repo, branches)
            found = [judge(ref) for ref in refs]
        except (OSError, subprocess.SubprocessError) as error:
            print(f"ended.py: GitHub gave no answer, asking again: {error}", file=sys.stderr)
            if options.once:
                sys.exit(2)
            time.sleep(pause(0) if isinstance(error, Spent) else wait)
            continue
        states = [state for state, _ in found]
        tries = tries + wait // 60 if "none" in states else 0
        code = ends(states, tries, options.red)
        if code is not None or options.once:
            for branch, (state, lines) in zip(branches, found):
                print(f"{state} {branch}", *lines, sep="\n")
            sys.exit(3 if code is None else code)
        wait = pause(left)
        time.sleep(wait)


if __name__ == "__main__":
    main()
