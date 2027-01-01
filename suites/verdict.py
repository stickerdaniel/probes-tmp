"""The rule for planted faults, for plant.py and plant_copies.py.

A fault is found by a test that was green without it and is red in two runs with it.
--bail is left out of each command: both runs could stop at another test, and a found fault would count as missed.
A run over its limit finds nothing. A command that names no test counts as one test.
"""

import collections
import os
import re
import shlex
import signal
import subprocess

Run = collections.namedtuple("Run", "code passed failed output")

COLOUR = re.compile(r"\x1b\[[0-9;]*m")
NAMED = re.compile(r"^\((pass|fail)\) (.*?)(?: \[[\d.]+ ?m?s\])?$", re.MULTILINE)


def whole(command):
    words = list(map(str, command))
    return [word for index, word in enumerate(words) if word.split("=")[0] != "--bail" and not (index and words[index - 1] == "--bail" and word.isdigit())]


def tested(command, limit, cwd=None):
    command = whole(command)
    child = subprocess.Popen(command, cwd=cwd, env={**os.environ, "CLAUDECODE": ""}, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
    code = None
    try:
        output = child.communicate(timeout=limit)[0]
        code = child.returncode
    except subprocess.TimeoutExpired:
        os.killpg(child.pid, signal.SIGKILL)
        output = child.communicate()[0]
    text = COLOUR.sub("", output.decode(errors="replace").replace("\r\n", "\n"))
    if code is None:
        return Run(None, set(), [], text)
    names = collections.defaultdict(list)
    for state, name in NAMED.findall(text):
        names[state].append(name)
    if not names:
        names["fail" if code else "pass"].append(shlex.join(command))
    return Run(code, set(names["pass"]) - set(names["fail"]), list(dict.fromkeys(names["fail"])), text)


def judged(ask, green):
    first = ask()
    if first.code == 0:
        return "MISSED", []
    second = first if first.code is None else ask()
    if None in (first.code, second.code):
        return "HANGS", []

    def doubt(name):
        if name not in green:
            return " (does not count, not green without the fault)"
        return "" if name in first.failed and name in second.failed else " (does not count, red in one of two runs)"

    lines = [f"{name}{doubt(name)}" for name in dict.fromkeys([*first.failed, *second.failed])]
    if any(not doubt(name) for name in first.failed):
        return "caught", lines
    return "MISSED", [*lines, "the end of the output:", *first.output.strip().splitlines()[-5:]]
