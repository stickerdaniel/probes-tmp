import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
R = "packages/contracts/errors.ts"
S = "packages/format/cases.schema.json"
T = "bun test --timeout 60000 ./packages/contracts/errors.test.ts ./packages/format/schema.test.ts"

faults = {
    "a-dropped-error-is-back": [
        (R, "    OutcomeUnknown: {},\n", "    OutcomeUnknown: {},\n    DeviceOffline: {},\n"),
        (R, '  Redirected: { code: "redirected"', '  DeviceOffline: { code: "device_offline", summary: "The device does not answer.", next: askTheUser },\n  Redirected: { code: "redirected"'),
    ],
    "the-case-format-keeps-a-dropped-error": [(S, '                          "Redirected",\n                          "GrantDenied",\n                          "RecipeRemoved",', '                          "RecordingOff",\n                          "Redirected",\n                          "GrantDenied",\n                          "RecipeRemoved",')],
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
