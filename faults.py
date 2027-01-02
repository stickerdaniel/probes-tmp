R = "apps/desktop/src/effect/tool-run.ts"
T = "apps/desktop/src/effect/pages/Tool.ts"
S = "apps/desktop/src/lib/submissions.ts"
D = "apps/desktop/src/lib/drafts.ts"
F = {
    "a second copy goes out under a new intent": (R, "repeatOf !== undefined ? { repeatOf } : intentId", "repeatOf !== undefined ? { intentId: crypto.randomUUID() } : intentId"),
    "the page never looks before a copy": (R, "    const found = yield* look(change, submission);\n    if (found === \"over\") {\n      answered(held);", "    const found = attempt === null ? yield* look(change, submission) : known(\"unknown\", attempt);\n    if (found === \"over\") {\n      answered(held);"),
    "an arrival that the person has not seen sends a copy": (R, "if (told.knowledge === \"arrived\") return { ...found, told: { ...told, knowledge: \"sent\" } } satisfies Ending;", "if (told.knowledge === \"arrived\") return yield* sendCopy(change, submission, attempt ?? \"\", true);"),
    "an early press reaches the engine": (R, "until: at > Date.now() ? at : null", "until: null"),
    "a lost answer is asked again at once": (R, "if (mayHaveArrived(copy.failure)) return wasTold", "if (mayHaveArrived(copy.failure)) return (yield* ask(change, submission, attempt).pipe(Effect.map(Result.getOrElse(() => null)))) ?? (yield* lost(change, submission)); if (mayHaveArrived(copy.failure)) return wasTold"),
    "the second yes needs a third press": (R, "wasTold && Result.isSuccess(first) && isSent(first.success, attempt)", "false"),
    "a copy is sent for any earlier answer": (R, "if (error._tag === \"AttemptOpen\") {", "if (error._tag === \"AttemptOpen\" && repeatOf === undefined) {"),
    "an unknown attempt ends the press": (R, "error.paths?.includes(\"/repeatOf\") === true", "false"),
    "Run sends the intent again beside a known attempt": (R, "  held.attempt === undefined\n    ? send", "  held.intentId !== undefined\n    ? send"),
    "the attempt is not named after a lost answer": (R, "      naming(submission, state.attemptId);\n      return known(\"unknown\"", "      return known(\"unknown\""),
    "the attempt leaves the disk": (D, "account, intentId, ...attemptIn(named), state, at }]", "account, intentId, state, at }]"),
    "the attempt on the disk is not read": (D, "intentId: stored.intentId, ...attemptIn(stored), state", "intentId: stored.intentId, state"),
    "the button stays away after the minute": (T, "ToolMessage.Due())", "ToolMessage.Armed())"),
    "the button shows before the minute": (T, "outcome.knowledge !== \"pending\" && outcome.until === null", "outcome.knowledge !== \"pending\""),
    "the time is rounded down": (T, "Math.ceil(until / minute)", "Math.floor(until / minute)"),
    "a change at the site has a button": (T, "outcome.knowledge !== \"pending\" && outcome.until === null", "outcome.until === null"),
    "the page never looks at a change at the site": (T, "...(shown.knowledge === \"pending\"", "...(shown.knowledge === \"sent\""),
    "the button takes the second click of a double click": (T, "changeOf(key, account, fields), again === null)", "changeOf(key, account, fields), true)"),
    "the button stays closed after a copy": (T, "ToolMessage.Armed())))]", "ToolMessage.ChangedMenu({ open: false }))))]"),
    "a change that went out has no button": (R, "return Result.succeed(known(\"sent\", error.attempt));", "return Result.fail(error);"),
    "a refused copy starts a new change": (R, '(error._tag !== "AttemptRejected" || repeatOf !== undefined)', 'error._tag !== "AttemptRejected"'),
    "a refused copy has no button": (T, 'ending.again === null || failure._tag !== "Failure"', 'ending.again !== undefined'),
    "a refused copy hides the reason of the site": (T, "until: null, reason: failure.text", "until: null, reason: null"),
    "a lost copy of an arrived change is called arrived": (R, 'wasTold ? known("copyUnknown", attempt) : yield* lost', "yield* lost"),
    "a lost copy of an arrived change is forgotten": (R, ' || knowledge === "copyUnknown"', ""),
}
