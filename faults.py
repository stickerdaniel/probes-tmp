M = "packages/mirror/mirror.ts"
C = "packages/mirror/changelog.ts"
L = "packages/mirror/lifetime.ts"
D = "apps/engine/src/daemon.ts"
P = "packages/mirror/test/changelog-support.ts"


def log(name):
    return f"./packages/mirror/changelog.test.ts -t '{name}'"


def mir(name):
    return f"./packages/mirror/mirror.test.ts -t '{name}'"


def lif(name):
    return f"./packages/mirror/lifetime.test.ts -t '{name}'"


twice = log("a page read twice is one change and one hint")
content = 'const changed = retention.class === "log" && (known === undefined || known.removedAt !== null || known.body !== body || known.digest !== digest);'
identity = "json_array(scope, kinds, start, end, CASE WHEN start IS NULL OR end IS NULL THEN noticed_at END)"
order = "revision === undefined || known.sourceRevision === null || known.source !== source || known.sourceEpoch !== revision.epoch ? undefined : revision.number - known.sourceRevision;"
arrival = "change.removed || (known.removedAt === null && change.arrivedAt >= known.revision)"
projection = 'written || outcome === "same" ? "applied" : "kept"'
check = "if (!follows(saved, checkpoint, gaps)) return { _tag: \"Stale\", checkpoint: saved ?? null };"
batched = "      yield* Effect.forEach(gaps, (gap) => lost(source, gap), { discard: true });"
projected = "Effect.forEach(changes, (change) => changed(source, change))"
paged = "return { head: now, items, complete: within.length > limit ? (items.at(-1)?.sequence ?? after) : examined };"
origins = "source = NULL, source_epoch = NULL, source_revision = NULL WHERE entry"
bodies = "        yield* sql`UPDATE change_occurrence SET body = NULL, digest = NULL WHERE kind = ${kind} AND id = ${id} AND body IS NOT NULL`;\n"
epoch = "Effect.forEach(changes, (change) => changed(source, checkpoint === undefined || change.revision === undefined ? change : { ...change, revision: { ...change.revision, epoch: checkpoint.epoch } }))"
late = 'const gone = change.removed || (known !== undefined && known.removedAt !== null && !written);'
removedWords = "leaves its words in no column"

F = {
    "124 a number for each stored": (M, content, 'const changed = retention.class === "log";', twice),
    "125 compare the body alone": (M, " || known.digest !== digest);", ");", twice),
    "126 leave the class out of the read": (C, "WHERE class = 'log' ${beyond}", "WHERE true ${beyond}", log("a cached answer that is stored, expires, is withdrawn")),
    "127 compare the content without the class": (M, content, 'const changed = retention.class === "log" && (row === undefined || row.removedAt !== null || row.body !== body || row.digest !== digest);', log("a page that brings a cached entity is one update")),
    "128 compare with the cached row": (C, 'row?.retentionClass === "log" ? row : undefined', "row", log("an occurrence that arrived before a cached answer")),
    "129 the cached answer replaces the marker": (M, 'if (known?.retentionClass === "log" && retention.class === "cache") return "discarded";', 'if (known?.retentionClass === "log" && known.removedAt === null && retention.class === "cache") return "discarded";', log("a removal reaches the reader although a cached answer")),
    "130 a number for each write of the row": (M, content, 'const changed = retention.class === "log";', log("another attribution, another scope and a conflict mark give no hint")),
    "131 no unique identity": [
        (C, ".length > 0) return \"known\";", ".length > 1_000) return \"known\";", log("an occurrence delivered twice")),
        (M, "projection TEXT NOT NULL CHECK (projection IN ('applied', 'kept')),\n      UNIQUE (source, occurrence)", "projection TEXT NOT NULL CHECK (projection IN ('applied', 'kept'))"),
    ],
    "132 merge with the number of an occurrence": (C, "!own.has(sequence) && open(kind)", "open(kind)", log("an applied occurrence arrives alone")),
    "133 order by arrival": (C, order, "undefined;", log("two revisions of a message in both orders")),
    "133 record each as applied": (C, projection, '"applied"', log("two revisions of a message in both orders")),
    "134 one scale for both": (C, order, "revision === undefined ? undefined : revision.number - (known.sourceRevision ?? known.revision);", log("an edit and a removal with small revisions")),
    "135 the page forgets the revision": (M, "seq = excluded.seq, stamp = excluded.stamp", "seq = excluded.seq, stamp = excluded.stamp, source = NULL, source_epoch = NULL, source_revision = NULL", log("a late edit is kept under a page")),
    "136 the page wins an equal time": (M, "const same = known !== undefined && revision === known.revision;", "const same = false;", log("a page whose read began before an occurrence arrived")),
    "137 the removal waits for the clock": (C, arrival, "change.arrivedAt >= known.revision && (change.removed || known.removedAt === null)", log("a removal applies after the clock went back")),
    "137 the time of the row falls": (C, "Math.max(change.arrivedAt, known?.revision ?? change.arrivedAt)", "change.arrivedAt", log("after the clock went back")),
    "138 the time decides over a marker too": (C, arrival, "change.removed || change.arrivedAt >= known.revision", log("an older creation stays under a removal")),
    "139 the marker keeps the revision": [
        (M, origins, "source = source WHERE entry", log("a removal without a revision forgets the revision")),
        (C, "        yield* sql`UPDATE entity SET source = ${origin", "        if (origin !== undefined) yield* sql`UPDATE entity SET source = ${origin"),
    ],
    "139 a removal of the mirror keeps the revision": (M, origins, "source = source WHERE entry", mir("a removal without an occurrence forgets the revision")),
    "140 the second removal gives its revision": (C, "const unordered = change.removed && known !== undefined && known.removedAt !== null && orderOf(known, source, revision) === undefined;", "const unordered = false;", log("a second removal that cannot be compared")),
    "141 each page lifts a marker": [
        (M, "(revision < known.revision || (known.removedAt !== null && revision <= known.revision))", "(known.removedAt === null && revision < known.revision)", log("a page lifts the marker of an occurrence")),
        (M, "const same = known !== undefined && revision === known.revision;", "const same = known !== undefined && known.removedAt === null && revision === known.revision;"),
    ],
    "142 a checkpoint for each account": (C, "FROM change_checkpoint WHERE source = ${source} AND scope = ${checkpoint.scope}", "FROM change_checkpoint WHERE scope = ${checkpoint.scope}", log("two sources with the same tokens")),
    "143 less is applied": (C, 'if (holds(saved, brought)) return "older";', 'if (holds(saved, brought)) return "same";', log("one that says less")),
    "144 the later answer wins": (C, 'return holds(brought, saved) ? "filled" : "contradicted";', 'return "filled";', log("one where each side has a field")),
    "144 leave out the digest": (C, "known.digest !== (change.digest ?? null) || saved === undefined", "saved === undefined", log("one with more fields and another digest")),
    "145 a fill is recorded as kept": (C, projection, 'outcome === "replaced" || outcome === "same" ? "applied" : "kept"', log("a client that reads between two fills")),
    "146 the checkpoint moves with each event": (C, "      const covered = yield* Effect.forEach(coverage, proved);", "      const covered = yield* Effect.forEach(coverage, proved);\n      if (changes.length > 0 && checkpoint === undefined) yield* sql`UPDATE change_checkpoint SET token = CAST(token + 1 AS TEXT) WHERE source = ${source}`;", log("two events that share a token")),
    "147 one range from the first to the last": (C, "Effect.forEach(coverage, proved)", "Effect.forEach(coverage, (range) => proved({ ...range, start: Math.min(...coverage.map(({ start }) => start)), end: Math.max(...coverage.map(({ end }) => end)) }))", log("a batch whose source cannot show a part")),
    "148 the gap has no identity": (M, identity, "seq", log("a gap is written once when its batch comes again")),
    "149 know a gap by its start alone": (M, identity, "json_array(scope, kinds, start)", log("a longer gap from the same start")),
    "150 a gap without kinds": (C, "named.some(open) ?", "true ?", log("a caller for people alone")),
    "151 take the checkpoint of the batch": (C, check, "void saved;", log("a batch that follows an older or another checkpoint")),
    "151 write the occurrences before the check": (C, "      if (checkpoint !== undefined) {\n", "      if (checkpoint !== undefined) {\n        yield* Effect.forEach(changes, (change) => changed(source, change));\n", log("a batch that follows an older or another checkpoint")),
    "152 compare the token alone": (C, "next.predecessor === saved.token && (next.epoch === saved.epoch || gaps.some(({ start }) => start === null || start === saved.token))", "next.predecessor === saved.token", log("a new epoch of the source needs a gap")),
    "152 refuse the repeated gap": (C, batched, "      if (checkpoint === undefined && gaps.length > 0) return { _tag: \"Stale\", checkpoint: null };\n" + batched, log("a new epoch of the source needs a gap")),
    "153 take the epoch of the checkpoint": (C, projected, epoch, log("two scopes of a source with their own epochs")),
    "154 take the epoch of the checkpoint": (C, projected, epoch, log("a removed row comes back with a higher revision")),
    "155 a number for each delivery": (C, "occurrence !== undefined || news ?", "true ?", log("a change without an occurrence writes the entity alone")),
    "156 leave the scope out of the index": (M, "json_array(scope, kinds,", "json_array(kinds,", log("a gap of one chat and a gap without a scope")),
    "157 leave the kinds out of the index": (M, "json_array(scope, kinds,", "json_array(scope,", log("two gaps of two kinds in one batch")),
    "157 the order of the kinds counts": (C, "JSON.stringify([...new Set(gap.kinds)].toSorted())", "JSON.stringify(gap.kinds)", log("two gaps of two kinds in one batch")),
    "158 a hint for each commit": (M, "written(committed(batch))", "written(Effect.tap(committed(batch), () => options.wake ?? Effect.void))", log("a batch of known occurrences moves the checkpoint")),
    "159 publish the hint inside the transaction": (C, "return sql.afterCommit(", "return Effect.suspend(() =>", log("a part released inside an outer rollback")),
    "159 one hint for all fibers": [
        (C, "announced.get(fiber)", "announced.get(announced)", log("a commit gives its hint while another one waits")),
        (C, "announced.set(fiber, taken)", "announced.set(announced, taken)"),
    ],
    "160 two transactions for rows and checkpoint": (M, "written(committed(batch))", "Effect.andThen(written(committed({ source: batch.source, changes: batch.changes })), written(committed(batch)))", log("before the commit leaves a reader")),
    "161 note the number after the first page": (P, "      yield* between;\n    }\n  });\n\nexport const snapped", "      yield* between;\n    }\n  });\n\nexport const snapped", log("a client ends equal to the store")),
    "162 start again when the head has moved": (P, "      after = page.examined;\n      if (page.done) return pages;", "      after = pages < 50 && page.head.sequence !== client.at() ? undefined : page.examined;\n      if (page.done) return pages;", log("a snapshot ends after as many pages")),
    "163 leave out the removed rows": (C, "WHERE class = 'log' ${beyond}", "WHERE class = 'log' AND removed_at IS NULL ${beyond}", log("300 random orders")),
    "163 order by the id alone": [
        (C, "read`AND (id, kind) > (${after.id}, ${after.kind})`", "read`AND id > ${after.id}`", log("300 random orders")),
        (C, "ORDER BY id, kind LIMIT", "ORDER BY id LIMIT"),
    ],
    "163 the client applies kept": (P, '(item._tag === "event" && item.projection === "applied")', 'item._tag === "event"', log("300 random orders")),
    "165 changes above the head without the head": (C, paged, paged.replace("head: now", "head: { ...now, sequence: Math.max(now.sequence, after) }"), lif("an older copy of a store")),
    "169 number the old rows": (M, '    "INSERT INTO change_log (id, sequence) VALUES (1, 0)",', "    \"UPDATE entity SET seq = entry WHERE class = 'log'\",\n    \"INSERT INTO change_log (id, sequence) VALUES (1, 0)\",", mir("a store from before the change log")),
    "170 leave entity.text": (M, "text = NULL, digest = NULL, revision", "digest = NULL, revision", mir(removedWords)),
    "170 leave the bodies of the occurrences": (M, bodies, "", mir(removedWords)),
    "170 store the late body": (C, late, "const gone = change.removed;", mir(removedWords)),
    "171 write the coverage without its members": (M, "          if (held?.live !== members.length) return false;\n", "", log("a coverage that names a removed row")),
    "172 write each range": (C, "        if (other.length > 0) return false;\n", "", log("a range of people is left out")),
    "173 a new proof with each commit": (C, "      const covered = yield* Effect.forEach(coverage, proved);", "      const covered = yield* Effect.forEach(coverage, proved);\n      yield* sql`UPDATE coverage SET verified_at = max(verified_at, ${changes[0]?.arrivedAt ?? 0})`;", log("a commit without coverage leaves the time")),
    "174 read after 16 s": (C, '"15 seconds"', '"16 seconds"', log("a change without a hint is seen after 15 s")),
    "174 read after 14 s": (C, '"15 seconds"', '"14 seconds"', log("a change without a hint is seen after 15 s")),
    "175 read first, then subscribe": [
        (C, "Effect.map(PubSub.subscribe(wakes), (hints) => {", "Effect.map(Effect.flatMap(handles.borrow(account, ({ read }) => head(read)), (first) => Effect.map(PubSub.subscribe(wakes), (hints) => ({ first, hints }))), ({ first, hints }) => {", log("a change right after the first read")),
        (C, "return Stream.fromEffect(seen).pipe(", "return Stream.succeed(first).pipe("),
    ],
    "175 give each read": (C, "left.sequence === right.sequence && left.generation === right.generation", "false", log("a change right before the first read")),
    "176 end without an error": (C, "return Stream.fromEffect(seen).pipe(", "return Stream.catchCause(() => Stream.empty)(Stream.fromEffect(seen).pipe(", log("the stream ends with the error")),
    "177 stop at an empty page": (C, paged, "return { head: now, items, complete: items.at(-1)?.sequence ?? after };", log("a reader with a limit of one")),
    "177 a filtered page ends the snapshot": (C, "done: rows.length < limit", "done: rows.filter(({ kind }) => open(kind)).length < limit", log("a reader with a limit of one")),
    "179 keep the text": (M, "digest = ${digest}, text = ${text}, seq", "digest = ${digest}, seq", mir("a new digest at the same read time brings")),
    "179 keep the posting": (M, "            yield* indexed(known.entry, text ?? body);\n", "", mir("a new digest at the same read time brings")),
    "180 the log is never moved into the file": ("packages/mirror/store.ts", '  { set: "PRAGMA synchronous = FULL"', '  { set: "PRAGMA wal_autocheckpoint = 0", read: "PRAGMA wal_autocheckpoint", expected: 0 },\n  { set: "PRAGMA synchronous = FULL"', log("the write ahead log stays small")),
    "181 a made-up generation": (C, "`SELECT generation, sequence FROM change_log`", "`SELECT coalesce(generation, 1) AS generation, sequence FROM change_log`", log("a mirror without an epoch")),
    "182 no seq > 0 in the text": (C, "WHERE seq > 0 AND seq > ${after}", "WHERE seq > ${after}", log("a read from the middle of 200,000")),
    "182 NOT EXISTS in the query": (C, "WHERE seq > 0 AND seq > ${after} AND seq <= ${last}", "WHERE seq > 0 AND seq > ${after} AND seq <= ${last} AND NOT EXISTS (SELECT 1 FROM change_occurrence o WHERE o.seq = entity.seq)", log("a read from the middle of 200,000")),
    "wake: each account gives the same name": (L, "{ wake: wake(key.account) }", '{ wake: wake("a") }', lif("each account gives its own hints")),
}
del F["161 note the number after the first page"]
F["161 note the number after the first page"] = (P, "      if (page.done) return pages;\n      yield* between;", "      if (page.done) return pages;\n      yield* between;\n      if (pages === 1) client.from((yield* head(read)).sequence);", log("a client ends equal to the store"))
F["161 take the number of the last page"] = (P, "      if (page.done) return pages;", "      if (page.done) client.from(page.head.sequence);\n      if (page.done) return pages;", log("a client ends equal to the store"))
F["176 end without an error"] = [
    (C, "return Stream.fromEffect(seen).pipe(", "return Stream.fromEffect(seen).pipe(\n        (started) => started,", log("the stream ends with the error")),
    (C, "        Stream.changesWith((left, right) => left.sequence === right.sequence && left.generation === right.generation),\n", "        Stream.changesWith((left, right) => left.sequence === right.sequence && left.generation === right.generation),\n        Stream.catchCause(() => Stream.empty),\n"),
]
