"""python3 plant.py FAULTS PART COMMAND...

FAULTS is a Python file with F = {name: (file, old, new, *words)}, the words go to the end of COMMAND. PART is 1/4 for the first of four parts.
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


def main(source, part, *command):
    scope = {}
    exec(pathlib.Path(source).read_text(), scope)
    index, count = map(int, part.split("/"))
    faults = list(scope["F"].items())[index - 1 :: count]
    faults = [(name, fault if isinstance(fault[0], (list, tuple)) else [fault]) for name, fault in faults]
    for words in dict.fromkeys(tuple(changes[0][3:]) for _, changes in faults):
        if not passes([*command, *words]):
            sys.exit(f"Without a fault, this fails: {' '.join([*command, *words])}")
    wrong = []
    for name, changes in faults:
        words = changes[0][3:]
        before = {}
        absent = False
        for file, old, new, *_ in changes:
            path = pathlib.Path(file)
            text = path.read_text(encoding="utf-8")
            before.setdefault(path, text)
            if text.count(old) != 1:
                absent = True
                print(f"ABSENT  {name}: {file} has the text {text.count(old)} times", flush=True)
                break
            path.write_text(text.replace(old, new), encoding="utf-8")
        missed = not absent and passes([*command, *words])
        for path, text in before.items():
            path.write_text(text, encoding="utf-8")
        if not absent:
            print(f"{'MISSED ' if missed else 'caught '} {name}", flush=True)
        wrong += [name] if missed or absent else []
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main(*sys.argv[1:])
