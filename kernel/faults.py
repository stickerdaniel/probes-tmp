J, P = "packages/core/journal.ts", "apps/engine/src/platform.ts"
C, E = "./packages/core/journal.test.ts", "./apps/engine/src/journal-deletion.test.ts"
F = {
 "no-vacuum": [(J, "      yield* sql`VACUUM`;\n", "", C)],
 "no-marker": [(J, "      yield* sql`VACUUM`;\n", "      yield* sql`UPDATE claim SET identity = NULL WHERE ${claims} AND identity = ${swept}`;\n      yield* sql`VACUUM`;\n", C)],
 "open-write-emptied": [(J, "const isOver = sql`NOT (state = 'dispatched' AND outcome IS NULL)`;", "const isOver = sql`1 = 1`;", C)],
 "end-not-emptied": [(J, "if (forgotten.has(account)) return emptied([account]);", "", C)],
 "recipient-stays": [(J, "        yield* sql`DELETE FROM invalidation WHERE claim IN ${ended}`;\n", "", C)],
 "log-stays": [(J, "PRAGMA wal_checkpoint(TRUNCATE)", "PRAGMA wal_checkpoint(NOOP)", C)],
 "not-at-deletion": [(P, "() => emptying)", "() => Effect.void)", E)],
 "not-at-start": [(P, "Effect.as(emptied(registry, journal), journal)", "Effect.succeed(journal)", E)],
 "every-account": [(P, """rows.filter((row) => row.held?._tag === "Erased")""", "rows", E)],
 "last-write-unsaid": [("packages/core/attempt.ts", "const absent = yield* absentFor(authority, journal);", "const absent = yield* absentIn(journal);", "./packages/core/attempt.test.ts"), (P, "journal.emptiedAt(authority.account, scopeOf(authority.principal))", "Effect.succeed(undefined)", "./apps/engine/src/account-delete.test.ts")],
 "every-caller": [(J, "account = ${account} AND scope = ${scope} AND effect = 'write' AND class <> '' AND outcome", "account = ${account} AND effect = 'write' AND class <> '' AND outcome", C)],
 "never-sent": [(J, " AND outcome IN ('committed', 'maybe_committed') AND intent IS NULL", " AND intent IS NULL", C)],
 "other-account": [(J, "FROM claim WHERE account = ${account} AND scope = ${scope} AND effect = 'write' AND class <> '' AND outcome", "FROM claim WHERE ${account} = ${account} AND scope = ${scope} AND effect = 'write' AND class <> '' AND outcome", C)],
 "reader-hears-it": [("packages/core/attempt.ts", """    const authority = yield* checked(fenced, (current) => Effect.fromResult(writeAuthority(current, request)));
    const found = yield* journal.find""", """    const authority = yield* checked(fenced, (current) => Effect.fromResult(Result.map(authorize(current, request), (held) => held as Authority<"write">)).pipe(Effect.mapError(() => grantDenied)));
    const found = yield* journal.find""", "./packages/core/attempt.test.ts"), ("packages/core/attempt.ts", "Option.isNone(found) ? Effect.as(Effect.fromResult(writeAuthority(current, request)), absent)", "Option.isNone(found) ? Effect.as(Effect.void, absent)", "./packages/core/attempt.test.ts")],
 "kept-record": [(J, " AND intent IS NULL AND COALESCE(identity, ${swept}) = ${swept}", "", C)],
 "recording-empties": [(J, " AND class <> ''", "", C)],
 "recorded-steps-stay": [(J, "        yield* sql`DELETE FROM author_action WHERE claim IN ${ended}`;\n", "", C)],
 "open-recording-stays": [(J, "AND ended_at IS NULL`, afterwards(account, Effect.succeed(session))));", "AND ended_at IS NULL`, Effect.void));", C)],
 "website-claims-stay": [(J, "sql`DELETE FROM claim WHERE ${theirs} AND ${isLoose} AND ${isOver} AND identity IS NULL`", "Effect.void", C)],
 "later-recording-goes": [(J, "const claims = sql`${theirs} AND (${isLoose} OR id IN (SELECT claim FROM author_action WHERE session IN ${among(sessions)}))`;", "const claims = theirs;", C)],
}
