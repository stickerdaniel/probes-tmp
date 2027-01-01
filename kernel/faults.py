b = "packages/browser/"
SECTIONS = " ./packages/browser/test/sections.ts"
PAGES = " ./apps/engine/test/fixture/pages.ts -t 'one page at a time'"
F = {
    "two calls load at once": (b + "page/guard.ts", "only.take(1), () => only.release(1)", "only.take(0), () => only.release(0)", PAGES),
    "a call waits without an end": (b + "executor.ts", "Duration.millis(Math.max(0, startBy - now))", "Duration.minutes(5)", SECTIONS),
    "no check after the pages": (b + "executor.ts", "        yield* signedIn;\n        return walked;", "        return walked;", SECTIONS),
    "no check before the pages": (b + "executor.ts", "        yield* signedIn;\n        const seen", "        const seen", SECTIONS),
    "a pause lets the walk go on": ("apps/engine/src/lease.ts", "Effect.raceFirst(called(sessionId, ending(executor.visits(call, walk))), pausedOnce(account))", "called(sessionId, ending(executor.visits(call, walk)))", " ./apps/engine/test/fixture/pages.ts -t 'when the person pauses'"),
}
