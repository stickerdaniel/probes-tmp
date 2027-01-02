"""Read the log of a job: how many tests ran, which are red, which are slow, and what became of the planted faults.

A test is slow when it takes 3 times as long as the middle one of its siblings and at least 1 s. Siblings are the tests of one `describe`, or of one file when the `describe` has fewer than 4.
A test is near its limit from 60 % on. The limit of bun is the last --timeout in the log, or 5 s, and 60 s for `bun run test` of ownmcp/ownmcp. Playwright has 30 s, and 60 s in the interface suite.
"""

import collections
import re
import statistics

Test = collections.namedtuple("Test", "state file group name took limit")

SHARE = 0.6
TIMES = 3
LEAST = 1000
SHOWN = 10
ENGLISH = {"✓": "pass", "✘": "fail", "-": "skip", "ok": "pass", "FAILED": "fail", "ignored": "skip"}
UNITS = {"ms": 1, "s": 1000, "m": 60_000}
STAMP = re.compile(r"^\ufeff?\d{4}-\d\d-\d\dT[\d:.]+Z ", re.MULTILINE)
COLOUR = re.compile(r"\x1b\[[0-9;]*m")
BUN = re.compile(r"\((pass|fail|skip)\) (.*?)(?: \[([\d.]+) ?(ms|s)\])?")
PLAYWRIGHT = re.compile(r" +([✓✘-]) +\d+ (?:\[[^\]]+\] › )(\S+?):\d+:\d+ › (.*?)(?: \(([\d.]+)(ms|s|m)\))?")
CARGO = re.compile(r"test (\S+)(?: - should panic)? \.\.\. (ok|FAILED|ignored).*")
LIMIT = re.compile(r"--timeout[ =](\d+)")
OWN = "$ bun scripts/test.ts"
FILE = re.compile(r"(?:##\[group\])?(\S+\.[jt]sx?):")
FAULT = re.compile(r"(caught|MISSED|HANGS|SKIPPED) +(.*)")
STARTED = re.compile(r"[0-9a-f]{40}: .*")
VERDICT = re.compile(r"Without a fault, .*|\d+ of \d+ found.*|\d+ of \d+ faults do not fit.*")


def cleaned(log):
    return COLOUR.sub("", STAMP.sub("", log.replace("\r\n", "\n"))).split("\n")


def tests_in(lines):
    found, limit, page, file = {}, 5000, 30_000, ""
    for line in lines:
        if STARTED.fullmatch(line):
            limit, page = 5000, 60_000 if "interface" in line else 30_000
        if named := FILE.fullmatch(line):
            file = named[1].replace("\\", "/")
        elif one := BUN.fullmatch(line):
            key = file, one[2]
            if key not in found or one[3]:
                found[key] = Test(one[1], file, one[2].rpartition(" > ")[0], one[2], float(one[3] or 0) * UNITS[one[4] or "ms"], limit)
        elif one := PLAYWRIGHT.fullmatch(line):
            project = line.split("[")[1].split("]")[0]
            found[project, one[2], one[3]] = Test(ENGLISH[one[1]], one[2], one[3].rpartition(" › ")[0], one[3], float(one[4] or 0) * UNITS[one[5] or "ms"], page)
        elif one := CARGO.fullmatch(line):
            found["cargo", one[1]] = Test(ENGLISH[one[2]], "cargo", "", one[1], 0, 0)
        elif given := LIMIT.findall(line):
            limit = int(given[-1])
        elif line.startswith(OWN):
            limit = 60_000
    return list(found.values())


def slow_in(tests):
    groups, files = collections.defaultdict(list), collections.defaultdict(list)
    ran = [test for test in tests if test.state != "skip" and test.took]
    for test in ran:
        groups[test.file, test.group].append(test.took)
        files[test.file].append(test.took)
    for test in sorted(ran, key=lambda test: -test.took):
        siblings = groups[test.file, test.group]
        middle = statistics.median(siblings if len(siblings) > 3 else files[test.file])
        if test.took >= SHARE * test.limit:
            yield f"near its limit of {test.limit / 1000:g} s: {test.took / 1000:.1f} s  {test.name}"
        elif test.took >= max(LEAST, TIMES * middle):
            yield f"slow: {test.took / 1000:.1f} s, its siblings {middle / 1000:.1f} s  {test.name}"


def shortened(rows):
    return rows if len(rows) <= SHOWN else [*rows[:SHOWN], f"and {len(rows) - SHOWN} more"]


def faults_in(lines):
    shown = False
    for line in lines:
        if one := FAULT.fullmatch(line):
            shown = one[1] != "caught"
            if shown:
                yield f"{one[1]} {one[2]}"
        elif VERDICT.fullmatch(line):
            shown = line.endswith("nothing ran:")
            yield line
        elif shown and line.startswith("  "):
            yield f"  {line.strip()}"
        else:
            shown = False


def read(log, failed):
    lines = cleaned(log)
    tests = tests_in(lines)
    count = collections.Counter(test.state for test in tests)
    red = [f"red: {test.name}" + (f"  ({test.file})" if test.file else "") for test in tests if test.state == "fail"]
    faults = list(faults_in(lines))
    rows = [", ".join(f"{count[state]} {state}" for state in ("pass", "skip", "fail"))] if tests else []
    rows += [*red, *faults, *shortened(list(slow_in(tests)))]
    if failed and not red and all(row.startswith("Without a fault") for row in faults):
        errors = [index for index, line in enumerate(lines) if line.startswith("##[error]")]
        last = errors[0] if errors else len(lines)
        rows += ["the end of the output:", *(f"  {line}" for line in lines[max(0, last - 12) : last + 1] if line.strip())]
    return [row[:240] for row in rows]
