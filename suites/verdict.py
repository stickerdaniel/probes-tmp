"""The rule for planted faults, for plant.py and plant_copies.py.

A fault is found by a test that was green without it and is red in two runs with it.
--bail is left out of each command: both runs could stop at another test, and a found fault would count as missed.
A fault is skipped when the system skips every test that its command names. It is neither found nor missed.
A run over its limit finds nothing. A command that names no test counts as one test.
"""

import collections
import os
import pathlib
import re
import shlex
import shutil
import signal
import subprocess
import tempfile

Run = collections.namedtuple("Run", "code passed failed skipped output")

COLOUR = re.compile(r"\x1b\[[0-9;]*m")
BAIL = re.compile(r"(?<!\S)--bail(?:=\d+|\s+\d+)?(?=[\s;&|)\"']|$)")
NAMED = re.compile(r"^\((pass|fail|skip)\) (.*?)(?: \[[\d.]+ ?m?s\])?$", re.MULTILINE)


def line_of(command):
    """One word is a line for bash. Several words are one program with its arguments."""
    return command[0] if len(command) == 1 else shlex.join(map(str, command))


def whole(line, words=()):
    kept = [word for index, word in enumerate(words) if word.split("=")[0] != "--bail" and not (index and words[index - 1] == "--bail" and word.isdigit())]
    return " ".join([BAIL.sub("", line), *([shlex.join(kept)] if kept else [])])


def stop(child):
    if os.name == "nt":
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(child.pid)], capture_output=True)
    else:
        os.killpg(child.pid, signal.SIGKILL)


def tested(line, words, limit, cwd=None):
    line = whole(line, words)
    with tempfile.TemporaryDirectory() as folder:
        script = pathlib.Path(folder, "command")
        script.write_text(f"{line}\n", encoding="utf-8", newline="\n")
        child = subprocess.Popen([shutil.which("bash"), "-euo", "pipefail", script.as_posix()], cwd=cwd, env={**os.environ, "CLAUDECODE": ""}, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
        code = None
        try:
            output = child.communicate(timeout=limit)[0]
            code = child.returncode
        except subprocess.TimeoutExpired:
            stop(child)
            output = child.communicate()[0]
    text = COLOUR.sub("", output.decode(errors="replace").replace("\r\n", "\n"))
    if code is None:
        return Run(None, set(), [], [], text)
    names = collections.defaultdict(list)
    for state, name in NAMED.findall(text):
        names[state].append(name)
    if not names:
        names["fail" if code else "pass"].append(line)
    return Run(code, set(names["pass"]) - set(names["fail"]), list(dict.fromkeys(names["fail"])), list(dict.fromkeys(names["skip"])), text)


def judged(ask, green, skipped):
    if skipped and not green:
        return "SKIPPED", skipped
    first = ask()
    if first.code == 0:
        return "MISSED", [f"skipped on this system: {', '.join(skipped[:5])}{f' and {len(skipped) - 5} more' if len(skipped) > 5 else ''}"] if skipped else []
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
