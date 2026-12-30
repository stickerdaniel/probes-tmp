C = "packages/mirror/changelog.ts"
both = "./packages/mirror/changelog.test.ts ./packages/mirror/mirror.test.ts"
F = {
  "updated items ignore the kinds": (C, "!own.has(sequence) && open(kind)", "!own.has(sequence)", both),
  "a revision ignores its source": (C, "known.sourceRevision === null || known.source !== source ||", "known.sourceRevision === null ||", both),
  "an occurrence loses its author": (C, "attribution: change.attribution, body: change.body", "attribution: { author: null }, body: change.body", both),
  "an occurrence keeps one scope": (C, "yield* rows.shown({ kind, id, scope, attribution", "yield* rows.shown({ kind, id, scope: \"granted\", attribution", both),
  "a fill clears the conflict": (C, 'conflict: outcome === "filled" ? (known?.conflict ?? 0) : 0', "conflict: 0", both),
}
