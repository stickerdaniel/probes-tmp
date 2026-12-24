import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
DISPATCH = "apps/engine/src/dispatch.ts"
ERRORS = "packages/contracts/errors.ts"
PROJECTION = "apps/engine/src/catalog-projection.ts"
T = "bun test --timeout 60000 ./apps/engine/src/account-disconnect.test.ts ./apps/engine/src/account-delete.test.ts ./packages/contracts/errors.test.ts"

faults = {
    "any-absent-account-counts": [(DISPATCH, 'known.state === "disconnected" || known.state === "deleting" ? [known.account] : []', "[known.account]")],
    "a-deleting-account-stays-denied": [(DISPATCH, ' || known.state === "deleting"', "")],
    "told-without-access": [(DISPATCH, "usable.includes(each) && (account", "(account")],
    "names-the-others-too": [(DISPATCH, "usable.includes(each) && (account === undefined || each === account)", "usable.includes(each)")],
    "a-named-call-stays-denied": [(DISPATCH, ").pipe(explained(tool, chosen, afterSend));", ");")],
    "an-unnamed-call-stays-denied": [(DISPATCH, ".pipe(explained(tool, undefined, afterSend))", "")],
    "looks-only-at-connected-accounts": [(DISPATCH, "explained(tool, chosen, afterSend)", "explained(tool, chosen, fenced)")],
    "first-attempt-is-ignored": [(DISPATCH, "return yield* selected(choices, attempted);", "return yield* selected(choices, []);")],
    "the-owner-is-told-only-denied": [(PROJECTION, "return yield* Effect.flatMap(platform.refusalOf({ tool, ...(account === undefined ? {} : { account }) }, caller), (refusal) => Effect.fail(refusal));", 'return yield* Effect.fail({ _tag: "GrantDenied" as const });')],
    "the-owner-hears-of-connected-accounts-only": [(DISPATCH, "Effect.flatMap(Effect.provideContext(fencedOverKnown(caller), policy), (everKnown)", "Effect.flatMap(Effect.provideContext(fencedFor(caller), policy), (everKnown)")],
    "the-command-drops-the-name": [(PROJECTION, "{ tool, ...(account === undefined ? {} : { account }) }, caller), (refusal)", "{ tool }, caller), (refusal)")],
    "several-read-as-one": [(ERRORS, "accounts.length === 1 ?", "accounts.length > 0 ?")],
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
