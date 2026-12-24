import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
J = "packages/core/journal.ts"
W = "apps/engine/src/written.ts"
S = "apps/engine/src/settings-actions.ts"
P = "apps/engine/src/platform.ts"
T = 'bun test --timeout 60000 -t "the writes of|takes an erased account out of the list|keeps its limits and their changes|starts the writes of this device|activity device answers the owner|journal, beside a connected account, gone at the start" ./packages/core/journal.test.ts ./apps/engine/test/authority.test.ts ./apps/engine/src/device-activity.test.ts ./apps/engine/src/account-delete.test.ts ./apps/engine/src/account-disconnect.test.ts ./apps/engine/src/missing-store.test.ts'
WHERE = "WHERE rowid < ${below.place} AND effect = 'write' AND (${account} IS NULL OR account = ${account})"
LIMIT = "ORDER BY rowid DESC LIMIT ${limit + 1}`;\n      const writes"

faults = {
    "reads-are-in-the-list": [(J, WHERE, WHERE.replace(" AND effect = 'write'", ""))],
    "only-the-writes-of-the-owner": [(J, WHERE, WHERE.replace("effect = 'write'", "effect = 'write' AND scope = 'local-user/local'"))],
    "the-account-is-ignored": [(J, WHERE, WHERE.replace(" AND (${account} IS NULL OR account = ${account})", ""))],
    "a-page-counts-rows": [(J, WHERE, WHERE.replace("rowid <", "0 <")), (J, LIMIT, LIMIT.replace("${limit + 1}`", "${limit + 1} OFFSET ${cursor === undefined ? 0 : limit}`"))],
    "a-page-skips-a-write": [(J, "(writes.at(-1)?.attemptId ?? null)", "(rows[limit]?.id ?? null)")],
    "an-old-cursor-ends-the-list": [(J, "if (below === undefined) return yield* Effect.fail(cursorExpired);", "if (below === undefined) return { writes: [], cursor: null };")],
    "the-list-has-the-content": [(J, "attemptId: id, ...row, state: listedState(attempt), at", "attemptId: id, ...row, attempt, state: listedState(attempt), at")],
    "an-assistant-may-ask": [(W, '    if ((yield* Principal)._tag !== "Owner") return yield* Effect.fail(grantDenied);\n', "")],
    "a-deleted-account-is-unknown": [(W, "const { ever } = yield* Installed;", "const { known: ever } = yield* Installed;")],
    "a-missing-journal-looks-empty": [(P, "      lookup<RecordedWrites", "      Effect.orElseSucceed(lookup<RecordedWrites"), (P, 'journal.writesOf(request), "SqlError", () => Effect.fail(outcomeUnknown))),', 'journal.writesOf(request), "SqlError", () => Effect.fail(outcomeUnknown))), () => ({ writes: [], cursor: null })),')],
    "the-owner-loses-the-changes-of-a-disconnected-account": [(S, "[...held, ...kept]", "[...held]")],
    "an-assistant-reads-the-changes-of-a-disconnected-account": [(S, '    if ((yield* Principal)._tag !== "Owner") return yield* authorizedAmong(current, account);\n', "")],
    "the-owner-loses-the-limits-of-a-disconnected-account": [(S, "    yield* readerOf(account);\n    const settings = yield* SettingsStores;\n    if", "    yield* authorized(account);\n    const settings = yield* SettingsStores;\n    if")],
    "an-account-without-its-integration-breaks": [(S, "    if (Option.isNone(yield* settings.targets(account))) return yield* Effect.fail(unknownAccount(account));\n", "")],
    "a-new-journal-looks-old": [(W, "      ...(yield* startOf(yield* WriteJournal)),\n", "")],
    "a-disconnected-account-takes-a-new-limit": [(S, "    const actor = yield* authorized(account);", "    const actor = yield* readerOf(account);")],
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
