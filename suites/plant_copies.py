"""python3 plant_copies.py [--only NAME]... REPOSITORY FAULTS [COMMAND...]

FAULTS is the list of planted.py, the same as for `plant-faults`. --only runs the fault with this name alone.
Each old text is checked first. If one does not fit, the script names all that do not fit, and nothing runs (exit 2).
Each fault goes alone into a copy of the repository, 6 copies side by side. COMMAND is `bun test --isolate --timeout 10000` by default, and one line for bash or a program with its arguments.
The tests run without a fault first, as many at once as later with the faults. A red run stops the script and shows its output.
verdict.py has the rule that a test has to find a fault. Each failed test is named.
Exit 1 when a fault is not found, or when all are skipped.
"""

import argparse
import concurrent.futures
import pathlib
import queue
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile

from planted import Plant, Unfit, fitting, read, report
from verdict import judged, line_of, tested

COPIES = 6
LIMIT = 600
COMMAND = ("bun", "test", "--isolate", "--timeout", "10000")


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


def main(*given):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", action="append", default=[])
    parser.add_argument("repository")
    parser.add_argument("faults")
    parser.add_argument("command", nargs=argparse.REMAINDER)
    options = parser.parse_args(given)
    command = line_of(options.command or COMMAND)
    root = pathlib.Path(options.repository).resolve()
    try:
        faults = read(options.faults, options.only)
        fitting(root, faults)
    except Unfit as error:
        print(error, file=sys.stderr)
        return 2
    ends = list(dict.fromkeys(fault.words for fault in faults))
    count = min(COPIES, len(faults))
    cache = pathlib.Path.home() / ".cache/plant-copies"
    cache.mkdir(parents=True, exist_ok=True)
    base = pathlib.Path(tempfile.mkdtemp(dir=cache))
    free = queue.Queue()

    def first(words):
        at = free.get()
        try:
            return words, tested(command, words, LIMIT, at)
        finally:
            free.put(at)

    def plant(fault):
        at = free.get()
        try:
            with Plant(at, fault):
                return fault.name, *judged(lambda: tested(command, fault.words, LIMIT, at), *green[fault.words])
        finally:
            free.put(at)

    try:
        with concurrent.futures.ThreadPoolExecutor(count) as pool:
            for at in pool.map(lambda index: copy(root, base / str(index)), range(count)):
                free.put(at)
            green = {}
            for words, run in pool.map(first, [ends[index % len(ends)] for index in range(max(count, len(ends)))]):
                named = shlex.join(words) or command
                if run.code != 0:
                    print(run.output)
                    print(f"Without a fault, {named} {'hangs' if run.code is None else 'is red'}: {', '.join(run.failed) or 'no failed test'}")
                    return 1
                green[words] = (green[words][0] if words in green else run.passed) & run.passed, run.skipped
            for words, (names, _) in green.items():
                print(f"without a fault: {len(names)} green in {shlex.join(words) or command}")
            return report(pool.map(plant, faults))
    finally:
        shutil.rmtree(base)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    sys.exit(main(*sys.argv[1:]))
