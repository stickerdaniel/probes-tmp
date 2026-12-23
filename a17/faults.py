import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
ACT = "apps/engine/src/actions.ts"
CLIENTS = "packages/actions/clients.ts"
REPORTS = "packages/actions/reports.ts"
REFUSAL = '            if (definition.unsupported !== undefined) return { state: "not_supported" as const, build: definition.unsupported.build };\n'
PROFILES = "            const profiles = yield* Profiles;\n"
T = "bun test --timeout 120000 ./apps/engine/src/client-connect.test.ts ./packages/actions/clients.test.ts ./packages/actions/reports.test.ts"

faults = {
    "entry-for-an-assistant-that-cannot-connect": [(ACT, REFUSAL, "")],
    "profile-for-an-assistant-that-cannot-connect": [(ACT, REFUSAL + PROFILES, PROFILES + "            if (definition.unsupported !== undefined) yield* profiles.open(id);\n" + REFUSAL)],
    "evidence-without-a-refusal": [(CLIENTS, '    unsupported: { build: "2.0.25" },\n', "")],
    "refusal-with-an-older-build": [(CLIENTS, 'unsupported: { build: "2.0.25" }', 'unsupported: { build: "2.0.24" }')],
    "answer-without-the-version": [(REPORTS, "This was seen with version ${result.build}, and no", "No")],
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
