e='apps/engine/src/authoring.ts'
a='apps/engine/src/author.ts'
c='packages/mirror/capture.ts'
F = {
 'a deletion leaves the recording open': (e, '      yield* author.takeAway("recordingDeleted", (place) => isOf(selection, ownerOf(place)));\n', ''),
 'a deletion leaves the steps in the journal': (e, '      if (held === undefined) yield* Effect.ignore(Effect.flatMap(mirror.ensure,', '      if (Date.now() < 0) yield* Effect.ignore(Effect.flatMap(mirror.ensure,'),
 'the start leaves the steps of deleted recordings': (e, '      yield* swept(state, recording);\n', ''),
 'the start leaves steps without an end': (e, '      yield* settled(state);\n', ''),
 'the start removes what accounts sent': (e, 'isWebsiteAccount(account) && ', ''),
 'the sweep takes a website that keeps recordings': (e, ' && !kept.has(account)', ''),
 'a website ended in the middle is not found again': ('packages/core/journal.ts', 'FROM author_session UNION SELECT account FROM claim ORDER', 'FROM author_session GROUP BY account ORDER'),
 'the record keeps no reason': (a, 'reason: yield* text(reason), ', ''),
 'the record is kept for another assistant': (a, 'profile: scope }', 'profile: website }'),
 'a stop leaves the recording open in the store': (c, 'yield* interrupted(sql, (id) => begunHere.has(id));', 'yield* interrupted(sql, () => true);'),
 'the record names the website by its address': (a, 'website: new URL(place.website).host', 'website: place.website'),
}
