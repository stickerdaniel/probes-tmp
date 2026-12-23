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
T = "bun test --timeout 60000 ./apps/engine/src/grant-actions.test.ts"

faults = {
    "gone-accounts-left-out-of-the-new-action": [(PROFILES, "accountsAt([...resources, ...absent])", "accountsAt(resources)")],
    "raised-level-reaches-gone-accounts": [(PROFILES, ", ...absent.flatMap((account) => capped(saved, opened, account))]", "]")],
    "new-actions-on-reaches-gone-accounts": [(PROFILES, "tools.filter(({ name }) => !saved.known.includes(name)) : [];", "[] : [];")],
    "accepted-counts-for-a-gone-account": [(PROFILES, "    isAmong(resources, resource)\n      ? added", "    true\n      ? added")],
    "attempts-of-connected-accounts-alone": [(POLICY, "fencedOver(caller, everKnown)", "fencedOver(caller, present)")],
    "gone-account-as-unknown": [(ACCOUNTS, "absent: rows.flatMap(", "absent: [].flatMap(")],
    "tools-of-connected-sites-alone": [(ACCOUNTS, "...others.filter(", "...[].filter(")],
}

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
