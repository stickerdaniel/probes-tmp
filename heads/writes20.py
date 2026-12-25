import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
J = "packages/core/journal.ts"
W = "apps/engine/src/written.ts"
S = "apps/engine/src/settings-actions.ts"
P = "apps/engine/src/platform.ts"
A = "apps/engine/src/admission.ts"
TOOLS = "WHERE account = ${account} AND scope = ${scope} AND effect = 'write' AND tool IS NOT NULL ORDER BY tool`"
T = 'bun test --timeout 60000 -t "the writes of|a write that a restart held back|writes of one moment|activity writes asks for 20|a device without an account|takes an erased account out of the list|keeps its limits and their changes|starts the writes of this device|activity device answers the owner|journal, beside a connected account, gone at the start|the written tools of an account|the attempts of a write that the integration|the attempts of an account that left|an account whose integration is not installed" ./packages/core/journal.test.ts ./apps/engine/test/authority.test.ts ./apps/engine/src/device-activity.test.ts ./apps/engine/src/account-delete.test.ts ./apps/engine/src/account-disconnect.test.ts ./apps/engine/src/missing-store.test.ts ./apps/engine/src/grant-actions.test.ts ./apps/engine/src/account-without-recipe.test.ts'
WHERE = "WHERE effect = 'write' AND (${account} IS NULL OR account = ${account}) AND (COALESCE(dispatched_at, created_at), rowid) < (${from.moment}, ${from.place})"
LIMIT = "ORDER BY moment DESC, rowid DESC LIMIT ${limit + 1}"

faults = {
    "reads-are-in-the-list": [(J, WHERE, WHERE.replace("effect = 'write' AND ", ""))],
    "only-the-writes-of-the-owner": [(J, WHERE, WHERE.replace("effect = 'write'", "effect = 'write' AND scope = 'local-user/local'"))],
    "the-account-is-ignored": [(J, WHERE, WHERE.replace(" AND (${account} IS NULL OR account = ${account})", ""))],
    "a-page-counts-rows": [(J, WHERE, WHERE.replace("(COALESCE(dispatched_at, created_at), rowid) <", "(0, 0) <")), (J, LIMIT, LIMIT + " OFFSET ${cursor === undefined ? 0 : limit}")],
    "a-page-skips-a-write": [(J, "rows.length > limit ? shown.at(-1) : undefined", "rows[limit]")],
    "an-old-cursor-ends-the-list": [(J, "return row === undefined ? yield* Effect.fail(cursorExpired) :", "return row === undefined ? { moment: 0, place: 0 } :")],
    "the-list-has-the-content": [(J, "attemptId: id, ...row, state: listedState(attempt), at", "attemptId: id, ...row, attempt, state: listedState(attempt), at")],
    "a-late-send-stands-at-the-call": [(J, "SELECT rowid AS place, COALESCE(dispatched_at, created_at) AS moment", "SELECT rowid AS place, created_at AS moment"), (J, WHERE, WHERE.replace("COALESCE(dispatched_at, created_at)", "created_at"))],
    "a-cursor-follows-its-write": [(J, "{ readonly place: number }>`SELECT rowid AS place FROM claim WHERE id", "{ readonly place: number; readonly now: number }>`SELECT rowid AS place, COALESCE(dispatched_at, created_at) AS now FROM claim WHERE id"), (J, "{ moment: Number(moment), place: row.place }", "{ moment: Number(row.now), place: row.place }")],
    "a-read-passes-as-a-cursor": [(J, "WHERE id = ${id} AND effect = 'write'`", "WHERE id = ${id}`")],
    "an-assistant-may-ask": [(W, '    if ((yield* Principal)._tag !== "Owner") return yield* Effect.fail(grantDenied);\n', "")],
    "a-deleted-account-is-unknown": [(W, "const { ever } = yield* Installed;", "const { known: ever } = yield* Installed;")],
    "a-missing-journal-looks-empty": [(P, "      lookup<RecordedWrites", "      Effect.orElseSucceed(lookup<RecordedWrites"), (P, 'journal.writesOf(request), "SqlError", () => Effect.fail(outcomeUnknown))),', 'journal.writesOf(request), "SqlError", () => Effect.fail(outcomeUnknown))), () => ({ writes: [], cursor: null })),')],
    "the-owner-loses-the-changes-of-a-disconnected-account": [(S, "[...held, ...kept]", "[...held]")],
    "an-assistant-reads-the-changes-of-a-disconnected-account": [(S, '    if ((yield* Principal)._tag !== "Owner") return yield* authorizedAmong(current, account);\n', "")],
    "the-owner-loses-the-limits-of-a-disconnected-account": [(S, "    yield* readerOf(account);\n    const settings = yield* SettingsStores;\n    const limits", "    yield* authorized(account);\n    const settings = yield* SettingsStores;\n    const limits")],
    "one-moment-loses-a-write": [(J, WHERE, WHERE.replace("(COALESCE(dispatched_at, created_at), rowid) < (${from.moment}, ${from.place})", "COALESCE(dispatched_at, created_at) < ${from.moment}"))],
    "an-unknown-account-looks-empty": [(W, "    if (account !== undefined && !integrations.has(account)) return yield* Effect.fail(unknownAccount(account));\n", "")],
    "a-page-has-100-writes": [(W, "const pageLength = 20;", "const pageLength = 100;")],
    "a-device-without-accounts-looks-locked": [(P, "lookup<RecordedWrites, LookupFailure | CursorExpired>({ writes: [], cursor: null }, (journal) =>", "device.use((journal) =>")],
    "a-new-journal-looks-old": [(W, "      ...(yield* startOf(yield* WriteJournal)),\n", "")],
    "a-disconnected-account-takes-a-new-limit": [(S, "    const actor = yield* authorized(account);", "    const actor = yield* readerOf(account);")],
    "both-lists-share-one-key": [(A, '"ownmcp/engine/WriteHistory"', '"ownmcp/engine/WrittenTools"')],
    "an-engine-without-old-tools-refuses": [(A, 'defaultValue: () => () => Effect.succeed([])', 'defaultValue: () => () => Effect.fail({ _tag: "StoreLocked" })')],
    "the-list-of-writes-is-not-wired": [(P, "        Context.add(WriteHistory, historyOf(device, resume)),\n", "")],
    "the-written-tools-are-not-wired": [(P, "        Context.add(WrittenTools, writtenIn(device, resume)),\n", "")],
    "a-read-is-a-written-tool": [(J, TOOLS, TOOLS.replace(" AND effect = 'write'", ""))],
    "the-written-tools-of-another-caller": [(J, TOOLS, TOOLS.replace(" AND scope = ${scope}", " AND ${scope} IS NOT NULL"))],
    "the-written-tools-of-another-account": [(J, TOOLS, TOOLS.replace("account = ${account}", "${account} IS NOT NULL"))],
    "a-row-without-a-tool-is-a-tool": [(J, TOOLS, TOOLS.replace(" AND tool IS NOT NULL", ""))],
    "a-written-tool-comes-twice": [(J, "SELECT DISTINCT tool FROM claim", "SELECT tool FROM claim")],
}


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


share, of = map(int, os.environ.get("SHARE", "1/1").split("/"))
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
for name, edits in list(faults.items())[share - 1 :: of]:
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
