"""python3 plant.py FAULTS PART COMMAND...

FAULTS is a Python file with F = {name: (file, old, new, *words)}, the words go to the end of COMMAND. PART is 1/4 for the first of four parts.
Each fault goes into the clean checkout alone, then COMMAND runs. It has to fail. Exit 1 names the faults that it missed.
"""

import pathlib
import subprocess
import sys

LIMIT = 900


def passes(command):
    try:
        done = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=LIMIT)
        if done.returncode != 0:
            print("\n".join(line for line in (done.stdout + done.stderr).splitlines() if "FAILED" in line or line.startswith(("error", " left", "  left", " right"))), flush=True)
        return done.returncode == 0
    except subprocess.TimeoutExpired:
        print(f"no end within {LIMIT} s", flush=True)
        return False


def main(source, part, *command):
    scope = {}
    exec(pathlib.Path(source).read_text(), scope)
    index, count = map(int, part.split("/"))
    faults = list(scope["F"].items())[index - 1 :: count]
    for words in dict.fromkeys(tuple(fault[3:]) for _, fault in faults):
        if not passes([*command, *words]):
            sys.exit(f"Without a fault, this fails: {' '.join([*command, *words])}")
    wrong = []
    for name, (file, old, new, *words) in faults:
        path = pathlib.Path(file)
        text = path.read_text(encoding="utf-8")
        if text.count(old) != 1:
            wrong.append(name)
            print(f"ABSENT  {name}: {file} has the text {text.count(old)} times", flush=True)
            continue
        path.write_text(text.replace(old, new), encoding="utf-8")
        missed = passes([*command, *words])
        path.write_text(text, encoding="utf-8")
        print(f"{'MISSED ' if missed else 'caught '} {name}", flush=True)
        wrong += [name] if missed else []
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main(*sys.argv[1:])
