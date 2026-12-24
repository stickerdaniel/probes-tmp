import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
R = "packages/actions/registry.ts"
A = "apps/engine/src/account-actions.ts"
C = "packages/contracts/account-data.ts"
deletion = "./apps/engine/src/account-delete.test.ts"
grants = "./apps/engine/src/grant-actions.test.ts"
registry = "./packages/actions/registry.test.ts"

faults = {
    "a-class-can-be-named-twice": ([(C, ".check(Schema.isUnique())", "")], deletion, "a class that is named twice"),
    "an-assistant-has-the-deletion-again": ([(R, 'mcp: "none",\n  payload: DataDeletionRequest', 'mcp: "desktopControl",\n  payload: DataDeletionRequest')], deletion, "is no tool of an assistant"),
    "the-entries-of-the-deletion-are-wrong": ([(R, 'mcp: "none",\n  payload: DataDeletionRequest', 'mcp: "desktopControl",\n  payload: DataDeletionRequest')], registry, "names who calls each action"),
    "an-assistant-has-it-again-and-the-handler-lets-it": ([(R, 'mcp: "none",\n  payload: DataDeletionRequest', 'mcp: "desktopControl",\n  payload: DataDeletionRequest'), (A, "DataDeletionRequest) =>\n  Effect.gen(function* () {\n    if ((yield* Principal)._tag !== \"Owner\") return yield* Effect.fail(grantDenied);\n", "DataDeletionRequest) =>\n  Effect.gen(function* () {\n")], deletion, "is no tool of an assistant"),
    "the-handler-trusts-the-tool-list": ([(A, "DataDeletionRequest) =>\n  Effect.gen(function* () {\n    if ((yield* Principal)._tag !== \"Owner\") return yield* Effect.fail(grantDenied);\n", "DataDeletionRequest) =>\n  Effect.gen(function* () {\n")], grants, "the deletion of saved data is denied"),
    "nobody-can-delete": ([(A, "DataDeletionRequest) =>\n  Effect.gen(function* () {\n    if ((yield* Principal)._tag !== \"Owner\")", "DataDeletionRequest) =>\n  Effect.gen(function* () {\n    if ((yield* Principal)._tag !== undefined)")], grants, "the deletion of saved data is denied"),
}

def sh(only, files):
    return subprocess.run(["bun", "test", "--timeout", "60000", "-t", only, *files], capture_output=True, text=True, encoding="utf-8", errors="replace", shell=False)


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


mine = list(faults.values())[share - 1 :: shares]
control = sh("|".join(sorted({only for _, _, only in mine})), sorted({file for _, file, _ in mine}))
print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
missed = [] if control.returncode == 0 else ["control"]
if missed:
    print((control.stdout + control.stderr)[-6000:], flush=True)
for name, (edits, file, only) in list(faults.items())[share - 1 :: shares]:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(only, [file])
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
