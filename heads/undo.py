import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
F = "apps/desktop/src/effect/pages/Activity.ts"
R = "apps/desktop/src/effect/activity-reads.ts"
U = "apps/desktop/src/effect/activity-restore.ts"
faults = {
    "a-restore-names-no-change": ([(U, "const request = { account, expectedRevision: revision, reverses: change };", 'const request = { account, expectedRevision: revision, reverses: "" };')], "a limit comes back with one click"),
    "a-restore-sends-the-old-revision": ([(U, "revision: change.after,", "revision: change.before,")], "a limit comes back with one click"),
    "focus-stays-on-the-old-entry": ([(F, "const moved = restored ??", "const moved =")], "a limit comes back with one click"),
    "an-old-value-has-the-button": ([(U, " || !change.isHead", "")], "only the current value"),
    "a-restore-has-the-button": ([(U, ' || change.action === "restore"', "")], "only the current value"),
    "a-disconnected-account-has-the-button": ([(F, "accounts[account]?.connected === true", "accounts[account] !== undefined")], "only the current value"),
    "a-late-restore-says-nothing": ([(F, 'note?.key === key ?', "note?.key === row.id ?")], "came first, so nothing changes"),
    "the-line-goes-with-the-next-read": ([(F, "? {} : { restoring: null", "? { note: null } : { restoring: null")], "came first, so nothing changes"),
    "focus-goes-to-the-restore-of-another": ([(F, 'pressed === undefined || model.end?.kind === "changed" ? undefined', "pressed === undefined ? undefined")], "the same restore came first"),
    "the-line-names-nobody": ([(F, "callers[caller]?.name ?? activityCopy.you;", "activityCopy.you;")], "came first, so nothing changes"),
    "a-second-send-without-an-answer": ([(U, "    Effect.result,\n    Effect.map((sent)", '    Effect.retry({ times: 1, while: (error) => error._tag === "OutcomeUnknown" }),\n    Effect.result,\n    Effect.map((sent)')], "a restore without an answer"),
    "no-answer-is-a-failure": ([(U, 'mayHaveArrived(error) ? ended("unanswered")', 'error._tag === "RateLimited" ? ended("unanswered")')], "a restore without an answer"),
    "the-button-stays-off": ([(F, "{ restoring: null, end: null,", "{ end: null,")], "a restore without an answer"),
    "too-high-has-no-reason": ([(U, 'error.paths?.includes("/limit") === true', 'error.paths?.includes("/value") === true')], "above today"),
    "a-gone-account-has-no-reason": ([(U, 'if (missingAccount(error)) return ended("disconnected");\n', "")], "disconnected meanwhile"),
}


def read(path):
    return open(path, encoding="utf-8").read()


def write(path, text):
    open(path, "w", encoding="utf-8").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def sh(only):
    return subprocess.run(["bun", "run", "--cwd", "apps/desktop", "e2e", "--workers=2", "--project=chromium", "--retries=0", "activity.e2e.ts", "-g", only], capture_output=True, text=True, encoding="utf-8", errors="replace")


mine = list(faults.items())[share - 1 :: shares]
control = sh("|".join(re.escape(only) for _, (_, only) in mine))
output = control.stdout + control.stderr
print("control", control.returncode, re.findall(r"\d+ (?:passed|failed)", output), flush=True)
missed = [] if control.returncode == 0 else ["control"]
if missed:
    print(output[-4000:], flush=True)
for name, (edits, only) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(only)
    for path, text in before.items():
        write(path, text)
    output = run.stdout + run.stderr
    failed = re.findall(r"(\d+) failed", output)
    print(f"{name}: exit {run.returncode}, {failed[0] if failed else 0} red", flush=True)
    if run.returncode == 0 or not failed:
        missed.append(name)
        print(output[-2500:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
