"""python3 plant_copies.py REPOSITORY FAULTS

FAULTS is a Python file with FAULTS = [(name, file, old, new, test file)]. Each fault goes alone into a copy of the repository, 6 copies side by side.
The test files run without a fault first, as many at once as later with the faults. A red one stops the script and shows its output.
verdict.py has the rule that a test has to find a fault. Each failed test is named.
Exit 1 when a fault is not found.
"""

import concurrent.futures
import pathlib
import queue
import runpy
import shutil
import signal
import subprocess
import sys
import tempfile

from verdict import judged, tested

COPIES = 6
LIMIT = 600
TEST_LIMIT = "10000"


def copy(root, at):
    at.mkdir()
    listed = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], cwd=root, capture_output=True, text=True, check=True).stdout
    for each in listed.splitlines():
        if (root / each).is_file():
            (at / each).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(root / each, at / each)
    for linked in ("node_modules", "ownmcp"):
        if (root / linked).exists():
            (at / linked).symlink_to((root / linked).resolve())
    return at


def tests(at, test):
    return tested(["bun", "test", "--isolate", "--timeout", TEST_LIMIT, test], LIMIT, at)


def main(repository, source):
    root = pathlib.Path(repository).resolve()
    faults = runpy.run_path(source)["FAULTS"]
    files = list(dict.fromkeys(fault[4] for fault in faults))
    count = min(COPIES, len(faults))
    cache = pathlib.Path.home() / ".cache/plant-copies"
    cache.mkdir(parents=True, exist_ok=True)
    base = pathlib.Path(tempfile.mkdtemp(dir=cache))
    free = queue.Queue()

    def first(test):
        at = free.get()
        try:
            return test, tests(at, test)
        finally:
            free.put(at)

    def plant(fault):
        name, file, old, new, test = fault
        at = free.get()
        text = (at / file).read_text()
        try:
            if text.count(old) != 1:
                return name, "ABSENT", [f"{file} has the text {text.count(old)} times"]
            (at / file).write_text(text.replace(old, new))
            return name, *judged(lambda: tests(at, test), green[test])
        finally:
            (at / file).write_text(text)
            free.put(at)

    try:
        with concurrent.futures.ThreadPoolExecutor(count) as pool:
            for at in pool.map(lambda index: copy(root, base / str(index)), range(count)):
                free.put(at)
            green = {}
            for test, run in pool.map(first, [files[index % len(files)] for index in range(max(count, len(files)))]):
                if run.code != 0:
                    print(run.output)
                    print(f"Without a fault, {test} {'hangs' if run.code is None else 'is red'}: {', '.join(run.failed) or 'no failed test'}")
                    return 1
                green[test] = green.get(test, run.passed) & run.passed
            for test, names in green.items():
                print(f"without a fault: {len(names)} green in {test}")
            wrong = 0
            for name, state, lines in pool.map(plant, faults):
                wrong += state != "caught"
                print(f"{state:7} {name}", *(f"        {line}" for line in lines), sep="\n", flush=True)
        print(f"{len(faults) - wrong} of {len(faults)} found")
        return 1 if wrong else 0
    finally:
        shutil.rmtree(base)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    sys.exit(main(*sys.argv[1:]))
