j='packages/core/journal.ts'
F = {
 'the actions of an account stay': (j, '        yield* sql`DELETE FROM author_action WHERE claim IN ${ended}`;\n', ''),
 'the recordings of an account stay': (j, '        yield* sql`DELETE FROM author_session WHERE ${theirs} AND ended_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM author_action WHERE author_action.session = author_session.id)`;\n', ''),
 'an open recording stays after its end': (j, ' AND ended_at IS NULL`, afterwards(account, Effect.succeed(session))));', ' AND ended_at IS NULL`, Effect.void));'),
 'a running action of an account stays': (j, 'if (forgotten.has(account)) return emptied([account]);', ''),
 'a running action of a website stays': (j, 'dropping.has(held) ? dropped([account], [held]) : Effect.void', 'false ? dropped([account], [held]) : Effect.void'),
 'a later recording goes with the former one': (j, 'dropping.has(held) ? dropped([account], [held]) : Effect.void', 'held.length > 0 ? dropped([account], [held]) : Effect.void'),
 'the claims of a website stay': (j, 'sql`DELETE FROM claim WHERE ${theirs} AND ${isLoose} AND ${isOver} AND identity IS NULL`', 'Effect.void'),
 'the history of a website stays': (j, '["slot", "share", "fence", "history"]', '["slot", "share", "fence"]'),
 'the marks of a website go after the vacuum': (j, 'Effect.andThen(sweeping(claims, withoutClaims), sql`DELETE', 'Effect.andThen(Effect.andThen(sweeping(claims, Effect.void), sql.withTransaction(withoutClaims)), sql`DELETE'),
 'the marks of an account stay in free pages': (j, ' OR id IN (SELECT claim FROM author_action))`;\n  const sweptOf', ')`;\n  const sweptOf'),
 'a website that an end left half removed stays': (j, '(${isLoose} OR id IN (SELECT claim FROM author_action WHERE session', '(id IN (SELECT claim FROM author_action WHERE session'),
 'the shares of a website stay': (j, '["slot", "share", "fence", "history"]', '["slot", "fence", "history"]'),
}
