"""python3 plant.py [--only NAME]... FAULTS PART COMMAND...

FAULTS is the list of planted.py, the same as for `plant-faults`. PART is 1/4 for the first of four parts. --only runs the fault with this name alone.
Each old text is checked first. If one does not fit, the script names all that do not fit, and nothing runs (exit 2).
COMMAND is one line for bash, such as 'a > b && bun test', or a program with its arguments. The words of a fault go to its end.
It runs without a fault, and its output is shown. It has to pass.
Then each fault goes into the clean checkout alone, and COMMAND runs. verdict.py has the rule that a test has to find it. Each failed test is named.
Exit 1 when a fault is not found, or when all are skipped.
"""

import argparse
import pathlib
import sys

from planted import Plant, Unfit, fitting, read, report
from verdict import judged, line_of, tested

LIMIT = 300


def main(*given):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", action="append", default=[])
    parser.add_argument("faults")
    parser.add_argument("part")
    parser.add_argument("command", nargs=argparse.REMAINDER)
    options = parser.parse_args(given)
    root = pathlib.Path.cwd()
    try:
        faults = read(options.faults, options.only)
        fitting(root, faults)
    except Unfit as error:
        print(error, file=sys.stderr)
        sys.exit(2)
    index, count = map(int, options.part.split("/"))
    faults = faults[index - 1 :: count]
    line = line_of(options.command)
    green = {}
    for words in dict.fromkeys(fault.words for fault in faults):
        run = tested(line, words, LIMIT)
        print(run.output, end="", flush=True)
        if run.code != 0:
            sys.exit(f"Without a fault, this {'hangs' if run.code is None else 'fails'}: {' '.join([line, *words])}")
        green[words] = run

    def results():
        for fault in faults:
            with Plant(root, fault):
                state, lines = judged(lambda: tested(line, fault.words, LIMIT), green[fault.words].passed, green[fault.words].skipped)
            yield fault.name, state, lines

    sys.exit(report(results()))


if __name__ == "__main__":
    main(*sys.argv[1:])
