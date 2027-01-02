E = "./apps/engine/src/cancelled-calls.test.ts"
K = "./packages/core/dispatcher.test.ts -t 'nobody wants any more'"
F = {
    "the handoff asks nobody": [("packages/core/kernel.ts", "Effect.andThen(Effect.andThen(holdOf(binding).over, wanted), handedOff", "Effect.andThen(holdOf(binding).over, handedOff", K)],
    "the engine gives no answer": [("apps/engine/src/dispatch.ts", "wanted: Effect.flatten(Wanted), ", "", E)],
    "the call loses what its caller wants": [("apps/engine/src/dispatch.ts", "            Effect.provideService(Wanted, wanted),\n", "", E)],
    "a cancel changes nothing": [("packages/actions/registry.ts", "void (isWanted = false)", "void isWanted", E)],
    "a stop waits for an open follow": [("packages/actions/registry.ts", "startedWrite(request, Fiber.interrupt)", "startedWrite(request, Fiber.await)", "./apps/engine/src/connect.test.ts -t 'an open follow ends at once'")],
    "an unwanted write ends as unknown": [("packages/core/kernel.ts", 'if (failure._tag === "Unwanted") return networkUnavailable;', 'if (failure._tag === "Unwanted") return outcomeUnknown;', K)],
}
