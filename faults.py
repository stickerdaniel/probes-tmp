A = "apps/engine/src/capture-actions.ts"
D = "apps/engine/src/account-data.ts"
P = "apps/engine/src/platform.ts"
R = "packages/contracts/recording.ts"
F = {
    "an assistant reads the list": (A, "    const { recording, limit = pageLength, cursor } = request;\n    if ((yield* Principal)._tag !== \"Owner\")", "    const { recording, limit = pageLength, cursor } = request;\n    if ((yield* Principal)._tag === \"Owner\" && false)"),
    "the list takes two names": (A, "if (namesMany(request)) return yield* Effect.fail(oneOwner);\n    const after", "const after"),
    "the newest first, running or not": (A, "Number(other.open) - Number(one.open) || other.opened", "other.opened"),
    "the oldest first": (A, "other.opened - one.opened", "one.opened - other.opened"),
    "a page repeats its last recording": (A, "inOrder(after, place) < 0", "inOrder(after, place) <= 0"),
    "the cursor of a foreign list starts again": (A, "yield* placeIn(cursor)", "yield* Effect.orElseSucceed(placeIn(cursor), () => undefined)"),
    "the last page has a cursor": (A, "last === undefined || left.length === page.length ? null", "last === undefined ? null"),
    "the recording filter is ignored": (A, "(recording === undefined || row.id === recording) && ", ""),
    "the site filter is ignored": (A, "owner._tag === \"Site\" && owner.site === asked.site", "owner._tag === \"Site\""),
    "the account filter is ignored": (A, "owner._tag === \"Account\" && owner.account === asked.account", "owner._tag === \"Account\""),
    "a name keeps its control characters": (A, ".replaceAll(/[\\p{Cc}\\p{Bidi_Control}]+/gu, \" \")", ""),
    "a long name is dropped": (A, "letters.length > longestName ?", "letters.length > 1000 ?"),
    "an odd name fails the list": (A, "onNone: () => ({}), onSome", "onNone: () => ({ name: \"\" }), onSome"),
    "the address reaches the list": (A, "nameIn(row.last.target)", "nameIn(row.last.step)"),
    "the cause is lost": (A, "cause: cause ?? \"stopped\"", "cause: \"stopped\""),
    "a locked store looks empty": (A, "refused === undefined ? [] : [{ owner: named(owner), cause", "true ? [] : [{ owner: named(owner), cause"),
    "the delete takes two names": (A, "if (namesMany(request)) return yield* Effect.fail(oneOwner);\n    const { captureOwners", "const { captureOwners"),
    "an unknown recording counts as deleted": (A, "if (found === undefined) return yield* Effect.fail(", "if (found === undefined) return yield* Effect.succeed(undefined);\n    if (found === undefined) return yield* Effect.fail("),
    "a running recording counts as deleted": (A, "yield* Effect.fail(removal === \"running\" ? runningRecording : unknownRecording);\n  });", "undefined;\n  });"),
    "a locked store says unknown": (A, "refused === undefined ? error : refusedCapture(refused)", "error"),
    "one recording takes its whole owner": (A, "yield* removeRecording(found.owner, recording)", "(yield* (yield* AccountData).eraseCaptures(found.owner)) === undefined ? \"deleted\" : \"unknown\""),
    "the last recording leaves the account": (D, "(removal) => removal === \"deleted\"", "() => false"),
    "the activity says every recording": ("apps/engine/src/actions.ts", "...(request.recording === undefined ? {} : { single: true as const }), ", ""),
}
