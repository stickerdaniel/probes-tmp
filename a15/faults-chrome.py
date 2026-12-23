import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


PROFILES = "apps/engine/src/profiles.ts"
POLICY = "apps/engine/src/policy.ts"
ACCOUNTS = "apps/engine/src/accounts.ts"
T = 'bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "an account that rests or leaves"'

LEASE = "apps/engine/src/lease.ts"

faults = {
    "rest-ends-nothing": [(LEASE, "(still() ? chrome.end : Effect.void)", "Effect.void")],
    "rest-ends-the-browser-of-a-resumed-account": [(LEASE, "(still() ? chrome.end : Effect.void)", "chrome.end")],
    "rest-cuts-a-running-request": [(LEASE, "          Effect.andThen(\n            chrome.idle,\n            Effect.suspend(() => (still()", "          Effect.andThen(\n            Effect.void,\n            Effect.suspend(() => (still()")],
    "window-of-a-gone-account-stays": [(LEASE, "Effect.andThen(closed, withChrome(account, (chrome) => chrome.end))", "withChrome(account, (chrome) => chrome.end)")],
    "browser-of-a-gone-account-stays": [(LEASE, "Effect.andThen(closed, withChrome(account, (chrome) => chrome.end))", "closed")],
    "stopped-window-ends-as-an-interrupt": [(LEASE, "(Exit.hasInterrupts(exit) ? Effect.fail(unavailable) : exit)", "exit")],
}

if sys.platform != "win32":
    faults["write-in-the-pipe-as-not-sent"] = [("packages/browser/executor.ts", "(failure) => (carriesWrite ? unanswered(operation) : lost(account)(failure)),", "lost(account),")]
if sys.platform == "darwin":
    faults["rest-beside-a-window-is-lost"] = [(LEASE, "(still() ? chrome.end : Effect.void)", "(still() && !windows.has(account) ? chrome.end : Effect.void)")]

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
