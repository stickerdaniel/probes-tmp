import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
A = "apps/engine/src/accounts.ts"
P = "apps/engine/src/profiles.ts"
T = "bun test --timeout 60000 ./apps/engine/src/new-tools.test.ts"

faults = {
    "never-refused": [(P, "if (unnamed.length > 0) return Effect.fail", "if (unnamed.length > 99) return Effect.fail")],
    "refused-while-they-stay-off": [(P, 'saved.newTools === "off" && next.newTools === "level" ? unionOf(uninstalled', 'saved.newTools === "off" ? unionOf(uninstalled')],
    "only-the-first-name": [(P, "Not installed: ${integrations.join(\", \")}.", "Not installed: ${integrations[0]}.")],
    "without-access-counts": [(P, 'resourceLevel(next, account) === "none" ? [] : [account.integration]', "[account.integration]")],
    "judged-before-the-save": [(P, 'resourceLevel(next, account) === "none"', 'resourceLevel(saved, account) === "none"')],
    "a-deleted-account-counts": [(A, 'state === "erased" || state === "deleting" || Option', 'state === "deleting" || Option')],
    "a-waiting-deletion-counts": [(A, 'state === "erased" || state === "deleting" || Option', 'state === "erased" || Option')],
    "an-active-account-does-not-count": [(A, 'state === "erased" || state === "deleting" || Option', 'state === "erased" || state === "deleting" || state === "active" || Option')],
    "a-disconnected-account-does-not-count": [(A, 'state === "erased" || state === "deleting" || Option', 'state === "erased" || state === "deleting" || state === "disconnected" || Option')],
    "an-installed-integration-counts": [(A, " || Option.isSome(integrationOf(integration)) ? []", " ? []")],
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
