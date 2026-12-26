import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
U = "apps/desktop/src/effect/activity-restore.ts"
T = "bun test ./apps/desktop/src/effect/activity-restore.test.ts"

faults = {
    "a-change-without-values-has-the-button": [(U, 'if (change.history !== "retained" || !change.isHead', 'if ((change.setting === "limit" && change.history !== "retained" && change.history !== "capacity") || ("isHead" in change && !change.isHead)')],
    "an-old-value-has-the-button": [(U, " || !change.isHead", "")],
    "a-restore-has-the-button": [(U, ' || change.action === "restore"', "")],
    "the-old-revision-goes-out": [(U, "revision: change.after,", "revision: change.before,")],
    "a-rule-goes-out-without-its-id": [(U, "rule: change.ruleId };", "rule: null };")],
    "all-limits-are-one": [(U, "`limit ${change.key} ${change.name ?? \"\"}`", '"limit"')],
    "rule-ids-alone-count": [(U, ' || (setting.key === allTimes && pressed.key.startsWith(`${allTimes} `))', "")],
    "all-rules-are-one": [(U, "change.ruleId === null ? allTimes : `${allTimes} ${change.ruleId}`", "allTimes")],
    "the-pressed-entry-is-blamed": [(U, "newest === undefined || newest.id === pressed.id ? null", "newest === undefined ? null")],
    "too-high-has-no-reason": [(U, 'error.paths?.includes("/limit") === true', 'error.paths?.includes("/value") === true')],
    "no-answer-is-a-failure": [(U, 'mayHaveArrived(error) ? ended("unanswered")', 'error._tag === "RateLimited" ? ended("unanswered")')],
}


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, edits in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


control = sh(T)
print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
missed = [] if control.returncode == 0 else ["control"]
for name, edits in faults.items():
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(T)
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
