"""python3 plant.py FAULTS PART COMMAND...

FAULTS is a Python file with F = {name: (file, old, new)}. PART is 1/4 for the first of four parts.
Each fault goes into the clean checkout alone, then COMMAND runs. It has to fail. Exit 1 names the faults that it missed.
"""

import pathlib
import subprocess
import sys

LIMIT = 300


def passes(command):
    try:
        return subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=LIMIT).returncode == 0
    except subprocess.TimeoutExpired:
        return False


def main(faults, part, *command):
    scope = {}
    exec(pathlib.Path(faults).read_text(), scope)
    index, count = map(int, part.split("/"))
    if not passes(command):
        sys.exit("The command fails without a fault.")
    wrong = []
    for name, (file, old, new) in list(scope["F"].items())[index - 1 :: count]:
        path = pathlib.Path(file)
        text = path.read_text(encoding="utf-8")
        if text.count(old) != 1:
            wrong.append(name)
            print(f"ABSENT  {name}: {file} has the text {text.count(old)} times", flush=True)
            continue
        path.write_text(text.replace(old, new), encoding="utf-8")
        missed = passes(command)
        path.write_text(text, encoding="utf-8")
        print(f"{'MISSED ' if missed else 'caught '} {name}", flush=True)
        wrong += [name] if missed else []
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main(*sys.argv[1:])
