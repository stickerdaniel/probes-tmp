import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
DOC = "apps/engine/src/doctor.ts"
T = "bun test --timeout 120000 ./apps/engine/src/doctor.test.ts ./apps/engine/src/doctor-route.test.ts"

faults = {
    "absent-program-counts": [(DOC, 'if (state === "absent") return [];', 'if (state === "absent") return ["unknown" as const];')],
    "first-of-several-words": [(DOC, "word === undefined || others.length > 0 ?", "word === undefined ?")],
    "outdated-entry-reads-unknown": [(DOC, 'state === "other_installation" || state === "changed"', 'state === "changed"')],
    "relay-left-out": [(DOC, "relay_link: relay,", 'relay_link: "unknown" as const,')],
    "failed-setup-ends-the-report": [(DOC, "Effect.catchCause(Effect.timeoutOption(read, Duration.nanos(left)), () => Effect.succeed(Option.none<Setup>()))", "Effect.orDie(Effect.timeoutOption(read, Duration.nanos(left)))")],
    "setup-without-a-limit": [(DOC, "Effect.timeoutOption(read, Duration.nanos(left))", "Effect.map(read, Option.some)")],
    "setup-is-read-after-the-end": [(DOC, "if (left <= 0n) return Option.none<Setup>();", "")],
    "setup-is-never-asked": [(DOC, 'observation.engine === "answering" ? yield* setupUntil(end, setupRead) : Option.none()', 'observation.engine === "refused" ? yield* setupUntil(end, setupRead) : Option.none()')],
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
