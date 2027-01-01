"""Wait until a run that nobody waits for may start, and exit 0.

python3 fill.py JOBS [--macos JOBS] [--within MINUTES] && git push ...

At first every job needs an empty slot. The run moves up with its age: after half of the minutes half of the slots are enough, after all of them it starts.
"""

import argparse
import math
import sys
import time

import slots

PAUSE = 120


def needed(jobs, waited, within):
    """Return how many empty slots a run still needs after it has waited."""
    return {kind: math.ceil(min(count, slots.COUNT[kind]) * max(0, 1 - waited / within)) for kind, count in jobs.items()}


def wait(jobs, within):
    """Return the seconds that the run waited."""
    start = time.monotonic()
    while True:
        waited = time.monotonic() - start
        needs = needed(jobs, waited, within)
        if not any(needs.values()):
            return waited
        try:
            empty = slots.empty_slots()
        except slots.NO_ANSWER:
            print("fill.py: GitHub did not say which slots are empty, asked again later", file=sys.stderr, flush=True)
        else:
            if all(len(empty[kind]) >= count for kind, count in needs.items()):
                return waited
        time.sleep(min(PAUSE, within - waited))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("linux", type=int, metavar="JOBS")
    parser.add_argument("--macos", type=int, default=0, metavar="JOBS")
    parser.add_argument("--within", type=float, default=60, metavar="MINUTES")
    options = parser.parse_args()
    if min(options.linux, options.macos) < 0 or options.linux + options.macos < 1 or options.within <= 0:
        parser.error("name at least one job and more than 0 minutes")
    waited = wait({"linux": options.linux, "macos": options.macos}, options.within * 60)
    print(f"the run may start after {waited / 60:.0f} minutes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
