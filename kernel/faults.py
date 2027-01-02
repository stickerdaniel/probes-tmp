CHANGE = "./packages/format/change.test.ts"
K = "./packages/core/change-task.test.ts"
DOC, PAGE = "packages/format/document.ts", "packages/format/page-check.ts"
F = {
    "a refused status is allowed for a message": [(DOC, '(task.kind === "tokenThenWrite" || operation.repeatable !== true)', 'task.kind === "tokenThenWrite"', CHANGE)],
    "a token allows a refused status again": [(DOC, '(task.kind === "tokenThenWrite" || operation.repeatable !== true)', "operation.repeatable !== true", CHANGE)],
    "a status alone is a refusal": [("packages/core/recipe.ts", 'statusErrorOf(document, reply.status) === "Cooldown" ? throttled(operation, reply, false) : Effect.fail(unchanged(operation))', 'statusErrorOf(document, reply.status) === "Cooldown" ? throttled(operation, reply, false) : Effect.fail(reply.status === 422 ? new Rejected({ operation: operation.id, error: "UpstreamChanged" }) : unchanged(operation))', K)],
    "a redirect is named as one": [("packages/core/kernel.ts", '        yield* settled(claim, { outcome: "maybe_committed" }, "outcomeUnknown");\n        return yield* Effect.fail(outcomeUnknown);\n      });', '        yield* settled(claim, { outcome: "maybe_committed" }, "outcomeUnknown");\n        return yield* Effect.fail(failure._tag === "Redirected" ? toolErrorOf(failure) : outcomeUnknown);\n      });', "./packages/core/dispatcher.test.ts ./packages/browser/extension-executor.test.ts")],
    "a replayed redirect is named as one": [("packages/format/replay.ts", 'if (reply.status >= 300 && reply.status < 400) return { write: "maybe_committed", error: "OutcomeUnknown" };', 'if (reply.status >= 300 && reply.status < 400) return { write: "maybe_committed", error: "Redirected" };', "./packages/format/replay.test.ts")],
    "each message names its unique value as it likes": [(PAGE, "else if (unique.join() !== firstUnique.join())", "else if (false)", CHANGE)],
    "any tool shows a message": [(PAGE, "else if (changes(shown.task))", "else if (false)", CHANGE)],
    "a recipient may be missing": [(PAGE, " || !requiredOf(row).includes(to))", ")", CHANGE)],
    "a recipient may be a number": [(PAGE, '(fieldOf(row, to)?.["type"] !== "string" || !requiredOf(row).includes(to))', "!requiredOf(row).includes(to)", CHANGE)],
    "a message goes to another field than the compared one": [(PAGE, "!sentLive.includes(to) && !(derived.includes(to) && sentLive.length > 0)", "false", CHANGE)],
    "a message of a deleted account is forgotten": [("packages/core/journal.ts", "account IN (SELECT ${account} UNION ALL SELECT former FROM former_account WHERE account = ${account})", "account = ${account}", K)],
    "a new account takes no messages over": [("packages/core/journal.ts", "FROM json_each(${accounts}) WHERE true ON CONFLICT DO NOTHING", "FROM json_each(${accounts}) WHERE false ON CONFLICT DO NOTHING", K)],
    "a message of another account holds this one": [("packages/core/journal.ts", "SELECT former FROM former_account WHERE account = ${account}", "SELECT account FROM claim", K)],
    "any condition qualifies in the browser of the person": [("packages/browser/proof.ts", '(request.subject !== undefined && "provider" in request.subject)', "request.subject !== undefined", "./packages/browser/extension-executor.test.ts")],
}
