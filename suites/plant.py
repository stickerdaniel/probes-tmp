"""python3 plant.py FAULTS PART COMMAND...

FAULTS is a Python file with F = {name: (file, old, new, *words)}, the words go to the end of COMMAND. PART is 1/4 for the first of four parts.
COMMAND runs without a fault first, and its output is shown. It has to pass.
Then each fault goes into the clean checkout alone, and COMMAND runs. verdict.py has the rule that a test has to find it. Each failed test is named.
Exit 1 when a fault is not found.
"""

import pathlib
import sys

from verdict import judged, tested

LIMIT = 300


def main(source, part, *command):
    scope = {}
    exec(pathlib.Path(source).read_text(encoding="utf-8"), scope)
    index, count = map(int, part.split("/"))
    faults = list(scope["F"].items())[index - 1 :: count]
    green = {}
    for words in dict.fromkeys(tuple(fault[3:]) for _, fault in faults):
        run = tested([*command, *words], LIMIT)
        print(run.output, end="", flush=True)
        if run.code != 0:
            sys.exit(f"Without a fault, this {'hangs' if run.code is None else 'fails'}: {' '.join([*command, *words])}")
        green[words] = run.passed
    wrong = 0
    for name, (file, old, new, *words) in faults:
        path = pathlib.Path(file)
        text = path.read_bytes()
        if text.count(old.encode()) != 1:
            state, lines = "ABSENT", [f"{file} has the text {text.count(old.encode())} times"]
        else:
            try:
                path.write_bytes(text.replace(old.encode(), new.encode()))
                state, lines = judged(lambda: tested([*command, *words], LIMIT), green[tuple(words)])
            finally:
                path.write_bytes(text)
        wrong += state != "caught"
        print(f"{state:7} {name}", *(f"        {line}" for line in lines), sep="\n", flush=True)
    print(f"{len(faults) - wrong} of {len(faults)} found")
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main(*sys.argv[1:])
