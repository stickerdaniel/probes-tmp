import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
J = "packages/core/journal.ts"
S = "apps/engine/src/saved-accounts.ts"
T = 'bun test --timeout 60000 ./packages/core/journal.test.ts ./apps/engine/src/saved-accounts.test.ts ./apps/engine/src/connect.test.ts -t "deleted ones|used limits and the wait"'
TAKE = "if (deleted.length > 0) yield* Effect.mapError(journal.use((held) => held.takeOver(account, deleted)), storeLockedBy);"

faults = {
    "a-second-takeover-adds-again": [(J, "DO UPDATE SET spent = spent - taken + excluded.spent", "DO UPDATE SET spent = spent + excluded.spent")],
    "only-the-largest-count": [(J, "starts, SUM(spent), SUM(spent) FROM counter", "starts, MAX(spent), MAX(spent) FROM counter")],
    "its-own-use-is-lost": [(J, "DO UPDATE SET spent = spent - taken + excluded.spent", "DO UPDATE SET spent = excluded.spent")],
    "only-one-hold": [(J, "of holds) yield* coolDownIn(account", "of holds.slice(0, 1)) yield* coolDownIn(account")],
    "the-shorter-hold-wins": [(J, "for (const { origin, until, until_origin } of holds)", "yield* sql`DELETE FROM cooldown WHERE account = ${account}`;\n        for (const { origin, until, until_origin } of holds)")],
    "a-returning-account-takes-over": [(S, "row === undefined ? forgottenOn(integration, rows, yield* fence.use((held) => held.identities)) : []", "forgottenOn(integration, rows, yield* fence.use((held) => held.identities))")],
    "cleared-by-a-second-look": [(S, "journal.use((held) => held.passedOn(deleted))", "Effect.flatMap(Effect.all([registry.known, fence.use((held) => held.identities)]), ([later, named]) => journal.use((held) => held.passedOn(forgottenOn(integration, later, named))))")],
    "nothing-is-passed-on": [(J, "sql`DELETE FROM counter WHERE account IN", "sql`DELETE FROM counter WHERE 0 AND account IN")],
    "no-hold": [(J, "for (const { origin, until, until_origin } of holds)", "for (const { origin, until, until_origin } of holds.slice(0, 0))")],
    "nothing-is-taken-over": [(S, TAKE, "")],
    "another-site-counts": [(S, "(row.integration === site && row.held", "(row.held")],
    "a-disconnected-account-counts": [(S, " && !identities.some(({ account }) => account === row.account) ?", " && identities.length >= 0 ?")],
    "a-connected-account-counts": [(S, "row.held !== undefined && !isConnected(row) && !identities", "row.held !== undefined && !identities")],
    "only-what-the-registry-calls-deleted": [(S, "row.held !== undefined && !isConnected(row) && !identities", 'row.held !== undefined && row.held._tag !== "Disconnected" && !isConnected(row) && !identities')],
    "an-unfinished-deletion-does-not-count": [(S, "row.held !== undefined && !isConnected(row) && !identities", 'row.held !== undefined && row.held._tag !== "Deleting" && !isConnected(row) && !identities')],
    "cleared-before-the-registry-holds-it": [(S, TAKE, TAKE + "\n          yield* Effect.ignore(journal.use((held) => held.passedOn(deleted)));")],
    "no-reason": [("apps/engine/src/settings.ts", '((balance.taken ?? 0) > 0 ? { spentReason: "deleted_account" as const } : {})', "{}")],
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
