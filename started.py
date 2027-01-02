"""Check that GitHub started every check for the last push of a pull request of ownmcp/ownmcp.

python3 started.py NUMBER... [--within SECONDS]

Run it right after the last push of a pull request. A push one second after `gh pr create` can get no checks, and nobody hears of it.
The command reads which workflows on `main` start for each push of a pull request. It waits until all of them have a run for the head, for 90 s by default.
It names the workflows without a run and exits 1. A run that was cancelled counts as no run. It needs a signed-in gh.
"""

import argparse
import json
import re
import subprocess
import sys
import time

CODE = "ownmcp/ownmcp"
PAUSE = 10
PULL = """p%d: pullRequest(number: %d) { number state mergeable baseRefName headRefName headRefOid commits(last: 1) { nodes { commit { oid
  checkSuites(first: 50) { nodes { conclusion workflowRun { event workflow { name } } } } } } } }"""
FLOWS = """flows: object(expression: "main:.github/workflows") { ... on Tree { entries { name object { ... on Blob { text } } } } }"""


def block(text, key):
    """The lines below a key, or None without the key."""
    found = re.search(rf"^( *){re.escape(key)}:(.*)\n((?:\1 +.*\n|\s*\n)*)", text + "\n", re.MULTILINE)
    return found and found[2] + "\n" + found[3]


def expected(flows, base):
    """The name and the event of each workflow that starts for every push of a pull request to `base`."""
    for text in flows:
        name = re.search(r"^name: *(.+)$", text, re.MULTILINE)
        on = block(text, "on") or ""
        for event in ("pull_request", "pull_request_target"):
            rules = block(on, event)
            if rules is None or block(rules, "paths") is not None or block(rules, "paths-ignore") is not None:
                continue
            types, branches = block(rules, "types"), block(rules, "branches")
            if (types is None or "synchronize" in types) and (branches is None or base in re.findall(r"[\w./-]+", branches)):
                yield name[1].strip("\"'"), event


def missing(pull, flows):
    head = pull["commits"]["nodes"][0]["commit"]
    if head["oid"] != pull["headRefOid"]:
        return ["a run for the new head"]
    runs = {(one["workflowRun"]["workflow"]["name"], one["workflowRun"]["event"]) for one in head["checkSuites"]["nodes"] if one["workflowRun"] and one["conclusion"] != "CANCELLED"}
    return [name for name, event in expected(flows, pull["baseRefName"]) if (name, event) not in runs]


def advice(pull):
    if pull["mergeable"] == "CONFLICTING":
        return "It conflicts with its base, and GitHub starts no checks for it. Rebase it."
    if pull["headRefName"].startswith("release/"):
        return "Ask the CI lane, this is the release."
    return f"Close and reopen it: gh pr close {pull['number']} -R {CODE} && gh pr reopen {pull['number']} -R {CODE}"


def asked(numbers):
    owner, name = CODE.split("/")
    query = f'query {{ repository(owner: "{owner}", name: "{name}") {{ {FLOWS} {" ".join(PULL % (number, number) for number in numbers)} }} }}'
    done = subprocess.run(["gh", "api", "graphql", "-f", f"query={query}"], capture_output=True, text=True)
    if done.returncode != 0:
        sys.exit(f"started.py: {(done.stderr or done.stdout).strip()}")
    answer = json.loads(done.stdout)["data"]["repository"]
    return [entry["object"]["text"] for entry in answer["flows"]["entries"] if entry["name"].endswith((".yml", ".yaml"))], [answer[f"p{number}"] for number in numbers]


def main(numbers, within, ask=asked, pause=time.sleep):
    end = time.monotonic() + within
    while True:
        flows, pulls = ask(numbers)
        rows = [(pull, missing(pull, flows) if pull["state"] == "OPEN" else []) for pull in pulls]
        if not any(gone for _, gone in rows) or time.monotonic() >= end:
            break
        pause(PAUSE)
    for pull, gone in rows:
        start = f"#{pull['number']} {pull['headRefOid'][:9]}"
        if pull["state"] != "OPEN":
            print(f"{start}: {pull['state'].lower()}")
        elif gone:
            print(f"{start}: NOT STARTED: {', '.join(gone)}. {advice(pull)}")
        else:
            print(f"{start}: every check started")
    return 1 if any(gone for _, gone in rows) else 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("numbers", nargs="+", type=int)
    parser.add_argument("--within", type=float, default=90)
    options = parser.parse_args()
    sys.exit(main(options.numbers, options.within))
