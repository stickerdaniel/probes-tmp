import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
K = "packages/mirror/credential.ts"
S = "packages/mirror/store.ts"
SD = "packages/mirror/storage-doctor.ts"
P = "apps/engine/src/platform.ts"
D = "apps/engine/src/daemon.ts"
R = "apps/engine/src/account-registry.ts"
A = "apps/engine/src/account-erasers.ts"
SE = "apps/engine/src/settings.ts"
engine = "./apps/engine/src/missing-store.test.ts"
credential = "./packages/mirror/credential.test.ts"
store = "./packages/mirror/store.test.ts"
registry = "./apps/engine/src/account-registry.test.ts"
erasure = "./apps/engine/src/account-delete.test.ts"
answers = "of the key service is never a lost key"
LOST = 'yield* new StoreRefused({ reason: "KeyMissing", detail: "" })'
UNAVAILABLE = '      case "Unavailable":\n        return yield*'
OPEN = 'if (keyring._tag !== "Ready") return'
LOG = 'if (!isKeyMissing(error) || told.has(key.account)) return Effect.void;'
moving = sys.platform != "win32"

faults = {
    "an-error-loses-the-key": ([(K, UNAVAILABLE, f'      case "Unavailable":\n        if (generation === "retained" && settled.cause === "Indeterminate") return {LOST};\n        return yield*')], engine, "an error " + answers),
    "a-refusal-loses-the-key": ([(K, UNAVAILABLE, f'      case "Unavailable":\n        if (generation === "retained" && settled.cause === "Denied") return {LOST};\n        return yield*')], engine, "a refusal " + answers),
    "a-timeout-loses-the-key": ([(K, OPEN, 'if (keyring._tag !== "Ready" && keyring.cause !== "Indeterminate") return'), (P, "refused !== undefined && waits(held) ?", "refused !== undefined && held.state === \"locked\" ?")], engine, "a timeout " + answers),
    "a-locked-service-loses-the-key": ([(K, OPEN, 'if (keyring._tag !== "Ready" && keyring.cause !== "DefaultLocked") return')], credential, "counts as lost only while"),
    "a-timeout-loses-the-key-at-the-open": ([(K, OPEN, 'if (keyring._tag !== "Ready" && keyring.cause !== "Indeterminate") return')], credential, "counts as lost only while"),
    "a-renewal-trusts-the-start": ([(P, "    const renew = Effect.gen(function* () {\n      yield* retry;\n", "    const renew = Effect.gen(function* () {\n")], engine, "asks for the key once more"),
    "a-later-lock-keeps-the-loss": ([(P, "refused !== undefined && waits(held) ?", "refused !== undefined && held.state !== \"key_missing\" && waits(held) ?")], engine, "once the key service is locked again"),
    "a-disk-error-is-damage": ([(S, "cause.code === corrupt ||", "cause.code === corrupt || cause.code === 10 ||")], engine, "a disk error while a store opens"),
    "a-damaged-page-is-another-version": ([(S, '(isDamage(cause) ? sqlError("verify")(cause) : refused(reason, messageOf(cause)))', "refused(reason, messageOf(cause))")], store, "counts as damaged"),
    "an-empty-file-is-another-version": ([(S, " && isEmpty(options.path))", " && isDamage(undefined))")], store, "counts as damaged"),
    "a-folder-is-an-empty-file": ([(S, "stats?.isFile() === true && stats.size === 0", "stats !== undefined && (stats.isDirectory() || stats.size === 0)")], engine, "a folder in the place"),
    "damage-looks-unknown": ([(K, '  if (isUnreadable(error)) return "unreadable";\n', "")], engine, "tells journal with"),
    "the-old-file-is-deleted": ([(S, "renameSync(from.store, to.store);", "removed([from.store]);")], engine, "puts the old file aside"),
    "the-old-file-moves-before-the-new-one-is-written": ([(S, "      cleared();\n      return changed;\n", "      cleared();\n      if (renewing) setAside(file, 0);\n      return changed;\n")], engine, "its state in place"),
    "a-second-renewal-replaces-the-first-file": ([(S, "? freeName(file, now, turn + 1) : name;", "? name : name;")], store, "also within the same second"),
    "the-log-of-the-old-file-is-gone": ([(S, "linkSync(from.wal, to.wal);", "removed([from.wal]);")], store, "also within the same second"),
    "the-log-moves-before-the-store": ([(S, "linkSync(from.wal, to.wal);", "renameSync(from.wal, to.wal);")], store, "a new store never has its name"),
    "the-store-moves-before-its-log": ([(S, "  if (existsSync(from.wal)) linkSync(from.wal, to.wal);\n  if (!absent(from.store)) renameSync(from.store, to.store);\n", "  if (!absent(from.store)) renameSync(from.store, to.store);\n  if (existsSync(from.wal)) linkSync(from.wal, to.wal);\n")], store, "a new store never has its name"),
    "a-newer-version-has-no-reason": ([(D, 'error.reason === "FutureSchema"', 'error.reason === "UnknownHistory"')], engine, "from a newer version, the call"),
    "a-newer-list-has-no-reason": ([(R, "{ newer: (found ?? 0) > version }", "{ newer: false }")], engine, "from a newer version, the call"),
    "a-lock-hides-the-newer-version": ([(P, "{ ...held, state: refused }", "{ ...held, state: refused, reason: null }")], engine, "still tells the newer version"),
    "a-full-disk-has-no-reason": ([(P, '(limit === undefined ? null : "storage_full")', "(limit === undefined ? null : null)")], engine, "tells a full disk for each store"),
    "a-full-list-has-no-reason": ([(P, 'isStorageFull(error) ? "storage_full" :', "isStorageFull(error) ? null :")], engine, "tells a full disk for each store"),
    "the-register-has-no-reason": ([(P, 'state._tag === "Unavailable" ? yield* reasonOf(fence, state.cause) : null', "null")], engine, "tells a full disk for each store"),
    "one-account-takes-the-files-of-all": ([(A, '(rows.every((row) => row.account === account || row.held?._tag === "Erased") ? setAside : () => [])', "(rows.length > 0 ? setAside : () => [])")], erasure, "leaves the files that storage renew put aside"),
    "files-stay-beside-an-erased-account": ([(A, 'row.account === account || row.held?._tag === "Erased"', "row.account === account")], erasure, "leaves the files that storage renew put aside"),
    "a-deletion-leaves-the-old-file": ([(A, "removeCredential, besides, classes", "removeCredential, classes")], engine, "the old file counts in the storage"),
    "the-old-file-does-not-count": ([(SD, "if (holdsSetAside(kept))", "if (holdsSetAside(browser))")], engine, "the old file counts in the storage"),
    "a-ready-device-asks-the-key-service": ([(P, 'before.some(({ state, restartFirst }) => state !== "ready" && !restartFirst) ? yield* attempted : undefined', "yield* attempted")], engine, "without a question to the key service"),
    "a-hanging-service-holds-the-answer": ([(P, 'const lookLimit = "4 seconds";', 'const lookLimit = "12 seconds";')], engine, "within 5 seconds"),
    "two-calls-ask-twice": ([(P, "const attempt = yield* Effect.forkIn(shared, lifetime);", "const attempt = yield* Effect.forkIn(Effect.andThen(forgotten, shared), lifetime);")], engine, "within 5 seconds"),
    "a-broken-key-can-be-renewed": ([(P, ' && state !== "key_malformed" && !restartFirst', " && !restartFirst")], engine, "with a broken key"),
    "a-broken-key-of-the-register-is-forgotten": ([(P, "registerKeyFails = stillMalformed(registerKeyFails, error);", "registerKeyFails = false;")], engine, "a broken key for accounts"),
    "a-broken-key-of-the-journal-is-forgotten": ([(P, 'failsOnKey(current.exit) ? "key_malformed" : stateOf(held)', "stateOf(held)")], engine, "a broken key for journal"),
    "a-removed-key-beside-the-old-register-stays-broken": ([(P, "const register = closed ? Effect.asVoid(registerOpened) : registerKeyFails ?", "const register = closed && !registerKeyFails ? Effect.asVoid(registerOpened) : registerKeyFails ?")], engine, "a damaged key beside the old file of accounts"),
    "a-removed-key-beside-the-old-journal-is-unknown": ([(P, 'if (identityOf(file)._tag !== "Absent") return start(opened);', 'if (identityOf(file)._tag !== "Absent" && !failsOnKey(current.exit)) return start(opened);')], engine, "a damaged key beside the old file of journal"),
    "a-broken-key-is-not-looked-at-again": ([(P, '=> state !== "ready" && !restartFirst) ? yield* attempted', '=> state !== "ready" && state !== "key_malformed" && !restartFirst) ? yield* attempted')], engine, "a damaged key beside the old file of settings"),
    "a-removed-key-of-the-register-stays-broken": ([(P, "registerKeyFails = Exit.isFailure(exit) && stillMalformed(registerKeyFails, Cause.squash(exit.cause));", "registerKeyFails = Exit.isFailure(exit);")], engine, "a broken key for accounts"),
    "a-silent-service-heals-the-register-key": ([(P, "registerKeyFails = Exit.isFailure(exit) && stillMalformed(registerKeyFails, Cause.squash(exit.cause));", "registerKeyFails = failsOnKey(exit);")], engine, "a broken key for accounts on a device"),
    "a-silent-service-heals-the-journal-key": ([(P, "if (Exit.isSuccess(exit) || !stillMalformed(true, Cause.squash(exit.cause))) current", "if (!failsOnKey(exit)) current")], engine, "a broken key for journal beside"),
    "a-missing-store-asks-no-key-service": ([(P, '=> state !== "ready" && !restartFirst) ? yield* attempted', '=> state !== "ready" && state !== "missing" && !restartFirst) ? yield* attempted')], engine, "offers a new start only while the key service is open"),
    "a-locked-neighbour-does-not-count": ([(P, 'refused !== undefined || after.some(({ state }) => state === "locked")', "refused !== undefined")], engine, "while another one is locked"),
    "a-damaged-page-is-never-noticed": ([(D, "generation, migrations, onDamage }", "generation, migrations }")], engine, "journal store with a damaged page"),
    "the-running-engine-hides-the-damage": ([(P, '      if (readiness === "ready" && suspect) return { readiness: "unknown" } satisfies JournalStatus;\n', "")], engine, "settings store with a damaged page"),
    "every-page-of-the-file-counts": ([(S, '      if ((yield* look) !== "sound") yield* judge;\n', "      yield* judge;\n")], store, "a second look on a new connection"),
    "a-damaged-page-passes": ([(S, '      if ((yield* look) !== "sound") yield* judge;\n', "")], store, "whichever page was hit"),
    "every-start-looks-at-every-page": ([(S, "options.onDamage !== undefined && existsSync(suspectFile(options.path))", "options.onDamage !== undefined")], store, "leaves the other pages alone"),
    "a-met-page-is-not-noted": ([(S, "        if (isDamage(cause)) onDamage();\n", "")], store, "makes the store suspect"),
    "a-good-look-keeps-the-doubt": ([(S, '      yield* Effect.ignore(attempt("verify", () => removed([suspectFile(options.path)])));\n', "")], store, "a cut write broke"),
    "a-stuck-mark-holds-a-healthy-store": ([(S, "Effect.ignore(attempt(\"verify\", () => removed([suspectFile(options.path)])))", "attempt(\"verify\", () => removed([suspectFile(options.path)]))")], store, "a mark that cannot be removed"),
    "an-unread-header-is-another-key": ([(S, "          if (!isReadable(options.path)) return unread();\n", "")], store, "gets a second try"),
    "one-bad-moment-is-a-loss": ([(S, "}), { times: 1, while:", "}), { times: 0, while:")], store, "gets a second try"),
    "sqlite-decides-what-is-damage": ([(S, "Effect.andThen(judge, Effect.fail(unread()))", "Effect.fail(damagedPage)")], store, "that the disk did not give"),
    "a-broken-page-hides-an-unread-one": ([(S, "failures.every((failure)", "failures.some((failure)")], store, "that the disk did not give"),
    "an-older-page-asks-for-restarts-for-good": ([(S, 'if (seen === "broken") return yield* damagedPage;', 'if (seen === "broken") return yield* unread();')], store, "an older state of one page"),
    "one-bad-look-is-damage": ([(S, "    const seen = yield* look;\n", '    const seen = "broken" as Look;\n')], store, "a second look on a new connection"),
    "a-broken-index-is-sound": ([(S, "in database | index /u", "in database /u")], store, "a second look on a new connection"),
    "an-unread-log-is-damage": ([(S, 'Effect.succeed(isDamage(error) ? "refused" : "held")', 'Effect.succeed("refused")')], store, "unless its log cannot be moved"),
    "a-page-that-the-log-has-whole-is-damage": ([(S, '    if (log === "held") return yield* unread();\n', "")], store, "while the log has it whole, also when"),
    "a-log-that-a-reader-holds-counts-as-moved": ([(S, 'return busy === 0 && logged === moved ? "moved" : "held";', 'return "moved";')], store, "while the log has it whole, also when"),
    "a-cut-store-stays-unknown": ([(S, 'Effect.succeed(isDamage(error) ? "refused" : "held")', 'Effect.succeed("held")')], store, "cut short between two pages"),
    "a-half-page-at-the-end-stays-unknown": ([(S, 'log === "refused" ? "whole" : yield* pagesOf(opened)', "yield* pagesOf(opened)")], store, "cut short inside a page"),
    "a-wrong-value-is-damage": ([(S, "/^\\*\\*\\* in database | index /u.test(line)", 'line !== "ok"')], store, "a second look on a new connection"),
    "a-page-without-memory-is-damage": ([(S, '    if (lines.some((line) => /(?:unable|failed) to get (?:the )?page/u.test(line))) return "unread";\n', "")], store, "a look without enough memory"),
    "a-look-without-memory-is-damage": ([(S, 'Effect.succeed(isDamage(error) ? "broken" : "unread")', 'Effect.succeed("broken" as Look)')], store, "a look without enough memory"),
    "a-look-without-memory-opens-the-store": ([(S, '    if (seen === "unread") return yield* unread();\n', "")], store, "a look without enough memory"),
    "a-full-disk-changes-the-answer": ([(S, 'Effect.runSync(Effect.ignore(Effect.try(() => writeFileSync(suspectFile(file), ""))))', 'writeFileSync(suspectFile(file), "")')], store, "a mark that cannot be written"),
    "the-log-of-an-empty-store-goes": ([(S, "stats?.isFile() === true && stats.size === 0", "stats?.isFile() === true && stats.size === 0 && !existsSync(`${file}-wal`)")], store, "damaged also beside its log"),
    "a-tool-call-hides-the-reason": ([("apps/engine/src/dispatch.ts", "{} : { told: error }", "{} : {}")], engine, "a tool call says the same"),
    "a-send-goes-out-without-the-limits": ([("apps/engine/src/dispatch.ts", 'Effect.mapError(stores.snapshot(account), (error) => new SettingsUnavailable(error._tag === "SqlError" || error._tag === "StorageFull" ? {} : { told: error }))', 'Effect.orElseSucceed(stores.snapshot(account), () => ({ limits: { classes: {}, routes: {}, accountPerDay: 1000 }, schedule: { on: false, closedDates: [], rules: [] }, zone: "Etc/UTC" }))')], engine, "a send without the key of the settings"),
    "a-removed-key-stays-broken": ([(P, "return failsOnKey(current.exit) ? rekeyed : Effect.void;", "return Effect.void;")], engine, "a broken key for settings"),
    "a-locked-device-offers-a-new-file": ([(P, "canRenew: held.canRenew && !barred", "canRenew: held.canRenew")], engine, "once the key service is locked again"),
    "a-missing-list-is-another-version": ([(R, "if (stats === undefined) return missing;", "if (stats === undefined) return refused;")], registry, "a registry that is missing"),
    "a-damaged-list-is-another-version": ([(R, "(stats.isFile() && stats.size === 0) || isDamaged(error) ? unreadable : isNewer(error) ? newer : refused", "refused")], registry, "a registry that is"),
    "new-settings-look-old": ([(D, "Effect.andThen(markRenewed(sql), stored)", "(ref === settingsKind.ref ? stored : Effect.andThen(markRenewed(sql), stored))")], engine, "settings whose key is gone"),
    "a-failed-renewal-keeps-its-new-key": ([(D, "      yield* create({ path: file, key, identity, migrations, renewing: true, prepared: (sql) => Effect.andThen(markRenewed(sql), stored) });\n", "      yield* stored;\n      yield* create({ path: file, key, identity, migrations, renewing: true, prepared: markRenewed });\n")], engine, "whose key is gone and its state in place"),
    "a-renewal-forgets-the-new-key": ([(D, "Effect.andThen(markRenewed(sql), stored)", "markRenewed(sql)")], engine, "journal whose key is gone: puts the old file aside"),
    "a-refused-new-key-counts": ([(K, 'if (made._tag === "Unavailable") return yield* new StoreLocked({ cause: made.cause });', 'if (made._tag === "Unavailable") return;')], engine, "refuses the new key"),
    "another-key-counts-as-the-new-one": ([(K, 'if (made._tag === "Missing" || !Buffer.from(Redacted.value(made.key)).equals(key)) return', 'if (made._tag === "Missing") return')], engine, "answers with another key"),
    "a-lost-new-key-counts": ([(K, 'if (made._tag === "Missing" || !Buffer.from(Redacted.value(made.key)).equals(key)) return', 'if (made._tag !== "Missing" && !Buffer.from(Redacted.value(made.key)).equals(key)) return')], engine, "holds no key afterwards"),
    "a-call-says-locked": ([(D, '  if (reason !== undefined) return { _tag: "StoreRefused", reason };\n', "")], engine, "tells journal without its key"),
    "the-log-repeats": ([(D, LOG, "if (!isKeyMissing(error)) return Effect.void;")], engine, "the log says once"),
    "the-log-is-silent": ([(D, LOG, "if (isKeyMissing(error) || told.has(key.account)) return Effect.void;")], engine, "the log says once"),
    "a-used-limit-has-no-window": ([(SE, "...wordsIn(limits, { key, name }), until:", 'label: null, window: "day" as const, until:')], engine, "without a store names each missing file"),
}
if moving:
    faults |= {
        "a-copy-needs-no-restart": ([(P, 'Exit.isSuccess(current.exit) && state !== "ready"', 'Exit.isSuccess(current.exit) && state === "missing"')], engine, "gone while the engine runs, needs a restart"),
        "a-copy-of-the-register-looks-ready": ([(P, ': restartFirst ? "unknown" : "ready";', ': "ready";')], engine, "gone while the engine runs, needs a restart"),
        "a-copy-of-the-list-looks-ready": ([(P, "Result.isSuccess(read) && listFile.replaced()", "Result.isSuccess(read) && listFile.absent()")], engine, "gone while the engine runs, needs a restart"),
        "a-new-register-is-not-remembered": ([(P, "        registerFile.opened();\n        return state;", "        return state;")], engine, "that the first sign-in of this run made"),
        "a-copy-of-the-register-takes-a-sign-in": ([(P, "        if (registerFile.replaced() && !registerFile.absent()) return yield* Effect.fail(storeLocked);\n", "")], engine, "takes no new sign-in"),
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
