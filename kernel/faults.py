F = {
    "another page with the same row proves the press": [("packages/browser/page/press.ts", "landsOn({}, proof.url, at.pathname) && ", "", "./packages/browser/test/press.ts -t 'page to look at'")],
    "the second copy of a change is a refusal": [("packages/core/recipe.ts", 'statusErrorOf(document, reply.status) === "Cooldown" ? throttled(operation, reply, false) : Effect.fail(unchanged(operation))', 'statusErrorOf(document, reply.status) === "Cooldown" ? throttled(operation, reply, false) : Effect.fail(reply.status === 422 ? new Rejected({ operation: operation.id, error: "UpstreamChanged" }) : unchanged(operation))', "./apps/engine/test/fixture/changes.ts -t 'second copy'")],
}
