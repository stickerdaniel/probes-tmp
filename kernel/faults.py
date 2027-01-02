C = "./packages/core/change-task.test.ts -t '%s'"
R = "packages/core/send-rule.ts"
J = "packages/core/journal.ts"
F = {
    "a new intent counts without an answer that asked": [(R, " && lost.agreed === true", "", C % "with a new intent that nobody asked for")],
    "a held intent counts as a yes": [(J, "WHERE used.scope = own.scope AND used.intent = own.intent", "WHERE used.scope = own.scope AND used.intent = own.intent AND 0", C % "that was held before")],
    "a held intent counts as a yes for a press": [(J, "WHERE used.scope = own.scope AND used.intent = own.intent", "WHERE used.scope = own.scope AND used.intent = own.intent AND 0", "./packages/core/page-press.test.ts -t 'repeats its held call'")],
    "the yes of another assistant counts": [(J, " AND held_send.scope = own.scope", "", C % "with the yes of another assistant")],
    "an intent from before the answer counts": [(J, " AND held_send.asked_at <= own.created_at", " AND held_send.asked_at IS NOT NULL", C % "stood in line before the answer")],
    "a wait leaves no trace of its intent": [(J, 'return failure._tag === "AttemptHeld" ? answeredWith(claim, { attempt: failure.attempt, asks: false }) : Effect.void;', "return Effect.void;", C % "that waited for an earlier send")],
    "an answer that asked is forgotten": [(J, 'if (failure._tag === "RepeatOpen") return answeredWith(claim, { attempt: failure.repeatOf, asks: true });', "", C % "still knows the answer that asked")],
    "a lost reply only asks to wait": [(R, 'waiting.outcome === "lost" ? "AskPerson" : "Wait"', '"Wait"', C % "within 60 s of a lost reply to look")],
    "repeatOf sends a third copy": [(R, "request.of === newest.id", "true", C % "if repeatOf is called twice")],
    "the target is read before the wait": [("packages/core/kernel.ts", "Effect.andThen(clear(apart), write)", "write", C % "reads the recipient again after the time in line")],
    "nobody stands in line": [(J, "(next, line) => line.withPermit(next)", "(next) => next", C % "sends every message that reads its recipient first")],
    "a message goes out without its one value": [("packages/core/change-task.ts", "!Object.hasOwn(unique, slot)", "false", C % "names the one value of a message another way")],
    "an empty name matches an empty name": [("packages/format/change.ts", ' || folded(entry) !== ""', " || true", C % "sends nothing for an empty name")],
}
