import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
E = "packages/mirror/erase.ts"
C = "apps/engine/src/account-erasers.ts"
D = "apps/engine/src/account-data.ts"
F = "packages/mirror/fence.ts"
T = "bun test --timeout 300000 ./apps/engine/src/full-deletion.test.ts ./apps/engine/src/account-data.test.ts ./apps/engine/src/account-delete-repair.test.ts"
STORED = '(yield* Effect.isSuccess(Effect.andThen(fence.forgotten(account), registry.apply(account, { _tag: state === "deleting" ? "Forget" : "Erase" }))))'

faults = {
    "an-unstored-class-end-is-an-error": [(E, "yield* Effect.ignore(Effect.uninterruptible(Effect.andThen(fence.erased(account, generation, removed, next), renew(generation, next))));", "yield* Effect.uninterruptible(Effect.andThen(fence.erased(account, generation, removed, next), renew(generation, next)));")],
    "an-unstored-last-key-is-an-error": [(C, "yield* Effect.option(erase(account, names))", "Option.some(yield* erase(account, names))")],
    "an-unstored-end-is-an-error": [(C, STORED, STORED.replace("yield* Effect.isSuccess(", "(yield* ").replace("))))", "))), true)"))],
    "an-unstored-end-reads-erased": [(C, 'state: stored ? state : ("deleting" as const)', "state")],
    "the-retry-knows-open-classes-only": [(D, "open.some((row) => row.account === account) || rows.some((row) => row.account === account && isDisconnected(row))", "open.some((row) => row.account === account)")],
    "the-retry-stops-after-a-failed-round": [(D, "ends.includes(false) || (yield* pending)", "(yield* pending)")],
    "a-closed-store-is-never-opened-again": [(D, "Effect.raceFirst(fence.opened, Effect.forever(Effect.andThen(Effect.sleep(every), Effect.exit(stores.resume))))", "fence.opened")],
    "a-part-of-the-data-ends-the-account": [(C, '(row.held?._tag === "Disconnected" && !(yield* isEnding(account)))', 'false')],
    "the-last-class-does-not-name-the-end": [(C, "takesAll ? [...new Set([...classes, ...names])] : classes", "takesAll ? classes : classes")],
    "an-answer-names-a-class-nobody-asked-for": [(C, "classes.includes(name) || result", "asked.includes(name) || result")],
    "an-old-deletion-counts-after-a-sign-in": [(F, "          sql`UPDATE lifetime SET state = 'open', generation = ${generation}, epoch = ${epoch} WHERE account = ${account}`,\n          sql`DELETE FROM erasure WHERE account = ${account} AND removed IS NOT NULL`,\n", "          sql`UPDATE lifetime SET state = 'open', generation = ${generation}, epoch = ${epoch} WHERE account = ${account}`,\n          Effect.void,\n")],
    "a-repair-keeps-the-old-deletion": [(F, "          sql`UPDATE lifetime SET state = 'open', generation = ${generation}, epoch = ${epoch} WHERE account = ${account}`,\n          sql`DELETE FROM erasure WHERE account = ${account} AND removed IS NOT NULL`,\n", "          sql`UPDATE lifetime SET state = 'open', generation = ${generation}, epoch = ${epoch} WHERE account = ${account}`,\n          Effect.void,\n"), (F, 'former = ${former.folder} WHERE attempt = ${attempt}`;\n        return "written" as const;', 'former = ${former.folder} WHERE attempt = ${attempt}`;\n        yield* sql`DELETE FROM erasure WHERE account = ${account} AND removed IS NOT NULL`;\n        return "written" as const;')],
    "the-retry-overtakes-a-repair": [(D, "(repairs ? Effect.succeed(false) : stores.finish(account))", "(repairs ? stores.finish(account) : stores.finish(account))")],
    "a-failed-end-counts-as-done": [(C, "return (yield* closed(account)).stored;", "yield* closed(account);\n            return true;")],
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
