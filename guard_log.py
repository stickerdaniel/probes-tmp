"""Count what the slot guard saw: runs without slots by branch prefix, and red passes.

python3 guard_log.py [START] [HOURS]   START in UTC such as 2026-12-24T21, default: the last hour
"""

import collections
import concurrent.futures
import datetime
import io
import json
import re
import subprocess
import sys
import zipfile

REPOSITORY = "repos/stickerdaniel/probes-tmp/actions"
LINE = re.compile(r"Z (ok |would cancel |##\[error\])(\S+) https://\S+/runs/(\d+)(: not checked)?")
STATES = {"ok ": "with slots", "would cancel ": "without slots", "##[error]": "cancelled"}


def gh(path):
    result = subprocess.run(["gh", "api", f"{REPOSITORY}/{path}"], stdout=subprocess.PIPE)
    if result.returncode:
        sys.exit(f"guard_log.py: gh could not read {path}, nothing counted")
    return result.stdout


def passes(start, end):
    page, found = 1, []
    while True:
        batch = json.loads(gh(f"workflows/guard.yml/runs?created={start:%Y-%m-%dT%H:%M:%SZ}..{end:%Y-%m-%dT%H:%M:%SZ}&per_page=100&page={page}"))["workflow_runs"]
        found += batch
        if len(batch) < 100:
            return found
        page += 1


def log(run):
    with zipfile.ZipFile(io.BytesIO(gh(f"runs/{run['id']}/logs"))) as archive:
        return "\n".join(archive.read(name).decode(errors="replace") for name in archive.namelist() if "/" not in name)


def main():
    hours = float(sys.argv[2]) if len(sys.argv) > 2 else 1
    length = datetime.timedelta(hours=hours)
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    start = datetime.datetime.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else now - length
    runs = passes(start, start + length)
    read = [run for run in runs if run["conclusion"] in ("success", "failure")]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        logs = list(pool.map(log, read))
    seen = {}
    for text in reversed(logs):
        for state, branch, number, unchecked in LINE.findall(text):
            if not unchecked:
                seen[number] = (branch.split("-")[0], STATES[state])
    table = collections.defaultdict(collections.Counter)
    for prefix, state in seen.values():
        table[prefix][state] += 1
    print(f"{start:%Y-%m-%d %H:%M} to {start + length:%Y-%m-%d %H:%M} UTC, every run counted once")
    print(f"{'branches':<24}" + "".join(f"{state:>15}" for state in STATES.values()))
    for prefix, states in sorted(table.items()):
        print(f"{prefix:<24}" + "".join(f"{states[state]:>15}" for state in STATES.values()))
    red = [(run, text) for run, text in zip(read, logs) if run["conclusion"] == "failure"]
    print(f"\nguard passes: {len(runs)}, red: {len(red)}, replaced by a newer one or still active: {len(runs) - len(read)}")
    for run, text in red:
        reason = re.search(r"Z (?:##\[error\]|curl: )(.*)", text)
        print(f"red {run['html_url']} {reason[1][:200] if reason else ''}")


if __name__ == "__main__":
    main()
