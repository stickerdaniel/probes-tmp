"""Usage: python3 sessions-faults.py <repository root> [--check] [part of a fault name | --shard <index> <count>]

Plants each fault, runs its test and restores the file. A fault holds one or more changes (file, old text, new text).
Exit code 0: every fault turned its test red through a failed assertion or a timeout, and every test is green without it.
"""
import pathlib
import re
import subprocess
import sys

B = "apps/engine/src/bridge/"
STORE, REMOTE, SERVING, WIRE, MIGRATE = (B + n for n in ("session-store.ts", "remote.ts", "serving.ts", "wire.ts", "migrate.ts"))
WORKER, POOL = B + "worker.ts", B + "pool.ts"
ERASERS = "apps/engine/src/account-erasers.ts"
LIFECYCLE = "apps/engine/src/account-lifecycle.ts"
CONNECTIONS, CONNECTED = B + "connections.ts", B + "connections.test.ts"
SAVED, DELETION, CHAT = (B + n for n in ("session-store.test.ts", "session-deletion.test.ts", "chat.test.ts"))

ONE_FRAME = [
    (WIRE, "for (let from = 0; from < total; from += limits.frameBytes) {", "for (let from = 0; from < total; from += total) {"),
    (WIRE, "body.subarray(from, from + limits.frameBytes)", "body.subarray(from, from + total)"),
]

# name, changes, test file, test name
FAULTS = [
    ("1 checks the address at the start alone", [(STORE, "json_each(${JSON.stringify(keys)})) AND EXISTS (SELECT 1 FROM bridge_session WHERE kind = 'site' AND value = ${site})`", "json_each(${JSON.stringify(keys)}))`")], SAVED, "is read for no other address"),
    ("1 opens the session of another address", [(STORE, "if (savedAt !== site) return yield* new SessionClosed", "if (false) return yield* new SessionClosed")], SAVED, "is read for no other address"),
    ("1 writes over the session of another address", [(STORE, "(format !== formats.writes || savedAt !== site)", "format !== formats.writes")], SAVED, "takes no change from a keeper of another address"),
    ("2 deletes the session with the worker", [(STORE, "      yield* heldOpen;\n", "      yield* Effect.addFinalizer(() => Effect.ignore(inStore((sql) => sql`DELETE FROM bridge_session`)));\n      yield* heldOpen;\n")], SAVED, "is there after a disconnect"),
    ("3 sends 3 MiB as one frame", ONE_FRAME, SAVED, "takes a change of 3 MiB whole"),
    ("3 has no limit for a session", [(STORE, ".bytes > limits.sessionBytes", ".bytes > Infinity")], SAVED, "refuses a change above its limit"),
    ("4 opens the database for each save", [(STORE, "      yield* heldOpen;\n", "")], SAVED, "is written after its key store was locked"),
    ("4 names a locked key store as disconnected", [(STORE, 'isLocked ? "locked" : "disconnected"', '"disconnected"')], SAVED, "behind a locked key store"),
    ("4 counts a start behind a locked key store", [
        (POOL, "        const session = yield* Effect.result(Scope.provide(keeper.opened, slot.scope));\n        if (Result.isFailure(session)) return session.failure.health;\n", ""),
        (POOL, "        held.generation += 1;\n", "        held.generation += 1;\n        const session = yield* Effect.result(Scope.provide(keeper.opened, slot.scope));\n        if (Result.isFailure(session)) return session.failure.health;\n"),
    ], SAVED, "behind a locked key store"),
    ("5 answers a failed commit with success", [(STORE, "Effect.fail(error) : unsaved)", "Effect.fail(error) : Effect.succeed(undefined as never))")], SAVED, "on a full disk"),
    ("6 leaves out the number of the format", [(STORE, '          yield* put(sql, "format", "", format);\n', "")], SAVED, "saves its format with its first key"),
    ("6 takes keys without a number as current", [(STORE, "migrationPath(formats, format ?? 0)", "migrationPath(formats, format ?? formats.writes)")], SAVED, "without a number"),
    ("7 deletes the folder of Chrome alone", [(ERASERS, "ids.has(row.integration)", "false")], DELETION, "alone leaves its messages"),
    ("7 forgets that a session is left", [(ERASERS, "(isBridge ? bridge.present(scope) : Effect.succeed(false))", "Effect.succeed(isBridge && false)")], DELETION, "is named as open"),
    ("8 holds a file whose key is gone", [(STORE, 'looked.failure.reason === "KeyMissing" ? 0', 'looked.failure.reason === "KeyMissing" && false ? 0')], DELETION, "in a file whose key is gone"),
    ("8 asks for the file of a deleted class", [(STORE, "entry.isDirectory() && existsSync(fileOf(store, entry.name)) ? [", "entry.isDirectory() ? ["), (STORE, "          : [],\n", '          : [{ store, generation: "g1", file: fileOf(store, "g1") }],\n'), (STORE, 'looked.failure.reason === "KeyMissing" ? 0', 'looked.failure.reason === "KeyMissing" && false ? 0')], DELETION, "after the messages"),
    ("8 names a locked key store as a broken file", [(STORE, '!== "Ready") return yield* new ClassHeld({ cause: "locked" })', '!== "Ready") return yield* new ClassHeld({ cause: "fileError" })')], DELETION, "is held as locked"),
    ("8 deletes nothing", [(STORE, "      yield* sql`DELETE FROM bridge_session`;\n", "")], DELETION, "that a kill cut short"),
    ("9 runs two changes side by side", [(SERVING, "        oneAtATime.withPermit(", "        ((work: Effect.Effect<never, never>) => work)(")], SAVED, "takes two changes of one value"),
    ("10 saves outside of one transaction", [(STORE, '          yield* put(sql, "format", "", format);\n', '          yield* put(sql, "format", "", format);\n          yield* sql`COMMIT`;\n          yield* sql`BEGIN`;\n'), (STORE, "yield* stored(sql, set);\n", "yield* Effect.void;\n"), (STORE, "          if (!isCurrent()) return", "          yield* change(sql, yield* headOf(sql));\n          if (!isCurrent()) return")], SAVED, "is the old one after a kill"),
    ("11 leaves out the check of the worker", [(STORE, "if (!isCurrent()) return yield* new WriterRetired();", "isCurrent();")], SAVED, "takes no change of a retired worker"),
    ("12 answers before the commit", [(REMOTE, "Effect.map(keeper.save({ set: unpacked(question), remove: question.remove }, () => !isRetired()), ()", "Effect.map(Effect.forkDetach(keeper.save({ set: unpacked(question), remove: question.remove }, () => !isRetired())), ()")], CHAT, "renews a token once for two workers"),
    ("13 saves the number before the content", [(STORE, "          yield* change(sql, yield* headOf(sql));\n          yield* put(sql, \"format\", \"\", format);\n", "          yield* put(sql, \"format\", \"\", format);\n          yield* change(sql, yield* headOf(sql));\n")], SAVED, "is changed over each format"),
    ("13 changes only the first step", [(MIGRATE, "steps.reduce(", "steps.slice(0, 1).reduce(")], SAVED, "is changed over each format"),
    ("14 saves after each step", [(SERVING, '        const next = migrated(state, steps, yield* read(yield* names("")));\n', '        for (const step of steps.slice(0, -1)) {\n          const partly = migrated(state, [step], yield* read(yield* names("")));\n          if (partly !== undefined) yield* ask((number) => ({ _tag: "Convert", ask: number, ...packed(partly) }));\n        }\n        const next = migrated(state, steps.slice(-1), yield* read(yield* names("")));\n')], SAVED, "whose worker is killed in its last step"),
    ("14 starts again after a step that throws", [(POOL, '  if (end === "session format") return { state: "incompatible", symptom: "session_format_change_failed" };\n', "")], SAVED, "whose step throws"),
    ("14 has no deadline for a step", [(B + "supervisor.ts", "receiving, exitOf(worker), Deferred.await(broken), tooLate]", "receiving, exitOf(worker), Deferred.await(broken)]")], SAVED, "whose step never ends"),
    ("15 saves an unreadable result", [(MIGRATE, "next.size > 0 && state.opens(next) ? next : undefined", "next.size > 0 ? next : undefined")], SAVED, "whose step unreadable"),
    ("15 sends an empty result", [(MIGRATE, "next.size > 0 && state.opens(next) ? next : undefined", "state.opens(next) ? next : undefined")], SAVED, "whose step empties"),
    ("16 runs the steps before the lock", [
        (WORKER, '      if (steps.length > 0) {\n        const isConverted = yield* Effect.mapError(serving.convert(state, steps), () => new Fault({ reason: "session" }));\n        if (!isConverted) return yield* new Fault({ reason: "session format" });\n      }\n', ""),
        (WORKER, "    const isLocked = yield*", '    if (steps.length > 0) yield* Effect.orDie(serving.convert((yield* Effect.orDie(Effect.scoped(open({ root, folders, wasm })))).state, steps));\n    const isLocked = yield*'),
    ], SAVED, "waits for the lock"),
    ("17 sends a changed session of 3 MiB as one frame", ONE_FRAME, SAVED, "of 3 MiB is changed whole"),
    ("18 saves the number in a second transaction", [(STORE, '          yield* put(sql, "format", "", format);\n', ""), (STORE, "          if (!isCurrent()) return yield* new WriterRetired();\n        }),\n      ),\n", '          if (!isCurrent()) return yield* new WriterRetired();\n        }),\n      ).pipe(Effect.andThen(put(sql, "format", "", format)), Effect.asVoid),\n')], SAVED, "is whole on one side of the commit"),
    ("20 leaves the session at a disconnect", [(LIFECYCLE, "Effect.andThen(logged(account)(stores.retire(account)), stores.endSession(account))", "logged(account)(stores.retire(account))")], DELETION, "deletes its session once its worker has ended"),
    ("20 deletes the session before the worker has ended", [(LIFECYCLE, "Effect.andThen(lease.retire(account), Effect.andThen(logged(account)(stores.retire(account)), stores.endSession(account)))", "Effect.andThen(Effect.andThen(stores.endSession(account), lease.retire(account)), logged(account)(stores.retire(account)))")], DELETION, "deletes also what its worker saved last"),
    ("20 forgets a disconnect that a kill cut short", [("apps/engine/src/daemon.ts", "    yield* Effect.exit(endSessions);\n", "")], DELETION, "that a kill cut short after the end of its worker"),
    ("20 hides a failed deletion", [(LIFECYCLE, "stores.endSession(account))", "Effect.ignore(stores.endSession(account)))")], DELETION, "behind a locked key store fails, and deletes the session in the same run"),
    ("20 tries a failed deletion at the next start alone", [("apps/engine/src/platform.ts", "() => leftover.open)", "() => Effect.void)")], DELETION, "behind a locked key store fails, and deletes the session in the same run"),
    ("20 records no failed deletion", [("apps/engine/src/daemon.ts", "    yield* Effect.exit(endSessions);\n", ""), ("apps/engine/src/daemon.ts", "    for (const account of yield* fence.erasures) yield* Effect.exit(finish(account));\n", "")], DELETION, "behind a locked key store fails, and deletes the session at the next start"),
    ("20 deletes the session at a pause", [(LIFECYCLE, "rest: lease.rest,", "rest: (account) => Effect.andThen(lease.rest(account), Effect.ignore(stores.endSession(account))),")], DELETION, "keeps its session"),
    ("19 opens a newer format as readable", [(STORE, "if (Result.isFailure(steps)) return yield* new SessionClosed", "if (Result.isFailure(steps)) return [];\n      if (Result.isFailure(steps)) return yield* new SessionClosed")], SAVED, "of a newer app"),
    ("21 deletes without the list of bridges", [(ERASERS, "bridgeAccounts(installation, registry, ids)", "bridgeAccounts(installation, registry, new Set())")], DELETION, "alone leaves its messages"),
    ("21 disconnects without the list of bridges", [("apps/engine/src/platform.ts", "(yield* Bridges).ids", "new Set<string>()")], CONNECTED, "also without its private folder"),
    ("21 lists no bridge of a folder", [(CONNECTIONS, "(yield* folderBridgesIn(installation)).keys()", "[]")], CONNECTED, "in a development run alone"),
    ("21 lists no bridge of the lock", [(CONNECTIONS, "bridgeStops(lock.mappings, (yield* Dev", "bridgeStops([], (yield* Dev")], CONNECTED, "also without its private folder"),
    ("21 keeps every session in memory", [(CONNECTIONS, "connected === undefined ? keptInMemory(known) :", "keptInMemory(known) ??")], CONNECTED, "after the end of the engine"),
    ("21 saves a sign-in on the disk", [(CONNECTIONS, "connected === undefined ? keptInMemory(known) :", "")], CONNECTED, "session of a sign-in in memory"),
    ("21 keeps the memory of an ended sign-in", [(CONNECTIONS, "keptInMemory(known)", "keptInMemory(stops)")], CONNECTED, "session of a sign-in in memory"),
    ("21 starts a bridge without formats", [(CONNECTIONS, "readable === undefined ? withoutFormat :", "readable === undefined ? memoryKeeper().keeper :")], CONNECTED, "bridge that declares none"),
    ("22 leaves the private folder", [(ERASERS, "fs.rm(folder, { recursive: true, force: true, maxRetries: 10 })", "Promise.resolve()")], CONNECTED, "loses its private folder with the class browser"),
    ("22 forgets that the private folder is left", [(ERASERS, "(length > 0 ? Effect.succeed(true) : session.present(scope))", "(length > Infinity ? Effect.succeed(true) : session.present(scope))")], CONNECTED, "loses its private folder with the class browser"),
    ("23 asks the list of bridges alone", [(ERASERS, "return fence !== undefined &&", "return fence === undefined && fence !== undefined &&")], CONNECTED, "no longer there"),
    ("24 tries no unwritten deletion again", [("apps/engine/src/account-data.ts", "      yield* Effect.forEach(yield* stores.sessionsLeft, ended);\n", "")], DELETION, "cannot be written down"),
    ("25 lists a folder in every run", [(CONNECTIONS, "(yield* Development) ?", "(yield* Development) || true ?")], CONNECTED, "in a development run alone"),
    ("26 leaves old pages to a reader", [(STORE, "return log?.busy === 0 ?", "return log !== undefined ?")], DELETION, "is held while a reader"),
    ("27 leaves the session of a replaced store", [(STORE, "store !== null && !lifetimes", "store === null && !lifetimes")], DELETION, "in a replaced store"),
    ("21 reads no formats of a folder", [(CONNECTIONS, "yield* folderFormats(development)", "formats[bridge]")], CONNECTED, "as one of the release does"),
    ("28 leaves the account closed when its session could not be ended", [("apps/engine/src/account-turns.ts", ".pipe(Effect.ensuring(reopened));", ".pipe(Effect.tapError(() => reopened), Effect.andThen(reopened));")], "apps/engine/src/account-turns.test.ts", "whose session could not be ended"),
    ("29 shows an open session in an answer", [(ERASERS, "entry.name !== sessionClass && (", "(")], DELETION, "that a failed disconnect left open is held under the class browser alone"),
    ("29 leaves out the saved files", [(ERASERS, "...files.classes, sessions", "sessions")], DELETION, "goes with its messages and leaves its saved files"),
]


def run(root, file, name):
    pattern = re.escape(name)
    try:
        done = subprocess.run(["bun", "test", "--timeout", "60000", "./" + file, "-t", pattern], cwd=root, capture_output=True, text=True, timeout=300)
        return done.returncode, done.stdout + done.stderr
    except subprocess.TimeoutExpired as error:
        return 124, str(error)


def planted(root, changes):
    texts = {}
    for file, old, new in changes:
        text = texts.get(file) or (root / file).read_text()
        if text.count(old) != 1:
            raise SystemExit(f"{file}: found {text.count(old)} times: {old!r}")
        texts[file] = text.replace(old, new)
    return texts


def main():
    root = pathlib.Path(sys.argv[1]).resolve()
    rest = [part for part in sys.argv[2:] if part != "--check"]
    if rest[:1] == ["--shard"]:
        chosen = FAULTS[int(rest[1])::int(rest[2])]
    else:
        chosen = [fault for fault in FAULTS if not rest or rest[0] in fault[0]]
    for _, changes, _, _ in chosen:
        planted(root, changes)
    if "--check" in sys.argv:
        return 0
    missed = []
    green = {}
    for name, changes, file, test in chosen:
        if (file, test) not in green:
            code, output = run(root, file, test)
            green[(file, test)] = code == 0
            if code != 0:
                print(f"RED WITHOUT A FAULT {file} {test}\n{output[-3000:]}")
        if not green[(file, test)]:
            missed.append(name)
            continue
        before = {path: (root / path).read_text() for path in {change[0] for change in changes}}
        try:
            for path, text in planted(root, changes).items():
                (root / path).write_text(text)
            code, output = run(root, file, test)
        finally:
            for path, text in before.items():
                (root / path).write_text(text)
        proof = next((line.strip() for line in output.splitlines() if re.search(r"error: expect|^\s*[-+] {2,}|timed out|AssertionError", line)), "no failed assertion found")
        print(f"{'red ' if code != 0 else 'MISSED'} {name}: {proof[:160]}", flush=True)
        if code == 0 or proof.startswith("no failed"):
            missed.append(name)
            if code != 0:
                print(output[-3000:])
    print(f"{len(chosen) - len(missed)} of {len(chosen)} proven, open: {missed}")
    return 1 if missed else 0


sys.exit(main())
