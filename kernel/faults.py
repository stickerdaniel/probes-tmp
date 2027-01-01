O = 'apps/engine/src/bridge/outcomes.ts'
P = 'apps/engine/src/bridge/provider.ts'
H = 'apps/engine/src/bridge/host.ts'
TO, TH, TP, TK = './src/bridge/outcomes.test.ts', './src/bridge/host.test.ts', './src/bridge/provider.test.ts', './test/bridge/kernel.test.ts'
GUARD = ('const isOutcome = Schema.is(WriteOutcome);', 'const isOutcome = (outcome: unknown): outcome is WriteOutcome => typeof outcome === "object" && outcome !== null && "_tag" in outcome;')
UNKNOWN = ('    case "Unknown":\n      return Result.fail(unclearEnd(called, heard));', '    case "Unknown":\n      return Result.fail(deniedBeforeCall(called.operation));')
F = {
 'an unknown end becomes a refusal, judged': (O, *UNKNOWN, TO),
 'an unknown end becomes a refusal, in the kernel': (O, *UNKNOWN, TK),
 'the tag of the outcome alone is read': (O, *GUARD, TO),
 'an unclear refusal counts, in the kernel': [(O, *GUARD, TK), (O, '    case "unclear":\n      return unclearEnd(called, heard);\n  }\n};\n\nexport const writtenOf', '    case "unclear":\n      return new Rejected({ operation, error: "RequestDenied" });\n  }\n};\n\nexport const writtenOf')],
 'a server error proves that nothing was sent': [(O, 'reason._tag === "Transport" && reason.retry === "retry"', 'reason.retry !== "uncertain"', TO), ('packages/bridge-sdk/post.ts', '.check(Schema.makeFilter(isProof, { expected: "a reason that proves that nothing was sent" }))', '', TO)],
 'a transport failure that would come again is a proof': [(O, 'reason._tag === "Transport" && reason.retry === "retry"', 'reason._tag === "Transport"', TO), ('packages/bridge-sdk/post.ts', '.check(Schema.makeFilter(isProof, { expected: "a reason that proves that nothing was sent" }))', '', TO)],
 'an own write gets another id': (H, 'own?.effect === "write" ? own.run(input, id)', 'own?.effect === "write" ? own.run(input, WriteRequestId.make(crypto.randomUUID()))', TH),
 'an own write runs twice': (H, 'own?.effect === "write" ? own.run(input, id)', 'own?.effect === "write" ? Effect.andThen(own.run(input, id), own.run(input, id))', TH),
 'the time is handed on as it is': (O, 'millis !== undefined && millis > 0 ? { until: now + Math.min(millis, longestWait), untilOrigin: "provider" } : { until: now + retryFallback, untilOrigin: "core" }', '({ until: now + (millis ?? 0), untilOrigin: "provider" })', TO),
 'a signed out read without the proof': (O, 'return new ProofFailed({ failure: new Rejected({ operation, error: "SignedOut" }) });', 'return new UpstreamChanged({ operation });', TO),
 'an older pause counts': (O, '(before?.state !== "rate_limited" || instantOf(before) !== instantOf(after)) ? after', 'true ? after', TO),
 'the outcome of another write counts': (O, ' || outcome.request !== request', '', TO),
 'a bridge takes the browser': (P, 'leaseOf: (_, account) => bridgeLease(bridge, connections, account)', 'leaseOf: (browser, account) => browser.leaseOf(account)', TP),
 'the names are held per kind': ('apps/engine/src/offered.ts', '(holders.get(name) ?? provider.id) !== provider.id)', '(holders.get(name) ?? provider.id) !== provider.id && bridges.has(holders.get(name) ?? "") === bridges.has(provider.id))', TP),
 'the list of rights keeps a name of another integration': ('apps/engine/src/accounts.ts', 'tools.filter(({ name }) => (offered.holderOf(name) ?? id) === id)', 'tools.filter(() => true)', TP),
 'the offer skips the declared operations': (P, 'refusalOf(integration, tool) ?? (takesObject(tool) ?', '(takesObject(tool) ?', TP),
 'the offer takes any input': (P, '(takesObject(tool) ? undefined', '(tool !== undefined ? undefined', TP),
 'the call skips the declared operations': (P, 'return refusalOf(integration, tool) === undefined ? Effect.succeed(', 'return tool !== undefined ? Effect.succeed(', TK),
 'the host skips the declared operations': (H, 'effectIn(capabilities, operation) === effect && isHeld(', 'isHeld(', TH),
 'a write is sent again after a lost reply': (H, 'WriteRequestId.make(claim)) ?? Effect.succeed(undefined)).pipe(', 'WriteRequestId.make(claim)) ?? Effect.succeed(undefined)).pipe(Effect.repeat({ while: (outcome) => outcome?._tag === "Unknown", times: 1 }), ', TK),
 'the kernel branches on a bridge': ('packages/core/kernel.ts', '      roles: binding.plan,\n    });', '      roles: binding.origin.startsWith("bridge:") ? [{ ...binding.plan[0], weight: binding.plan[0].weight + 1 }, ...binding.plan.slice(1)] : binding.plan,\n    });', TK),
 'the read before a write runs in its own fiber': (P, 'const found = yield* Effect.catchIf(looked, (failure) => before?.optional === true && saysNothing(failure), () => Effect.succeed(undefined));', 'yield* Effect.forkChild(looked);\n        const found = undefined;', TK),
 'every read before a write is optional': (P, 'before?.optional === true && saysNothing(failure)', 'saysNothing(failure)', TK),
 'the queue is asked after the claim': [(P, 'const full = busy(account);', 'const full = undefined as ReturnType<typeof busy>;', TK)],
 'the rows of a later history are awaited': (H, 'Effect.flatMap((answer) => jsonOf(ShownHistory)(shownHistory(answer)))', 'Effect.flatMap((answer) => (answer._tag === "Pending" ? Effect.never : jsonOf(ShownHistory)(shownHistory(answer))))', TK + ' -t "what a read of the history costs"'),
 'a call is booked as a request': (P, 'unit: "call"', 'unit: "request"', TK),
 'a pause before the connection is not seen': (H, '        yield* unpaused;\n', '', TH + ' ' + TK),
 'the deadline is not read': (H, '        if ((yield* Clock.currentTimeMillis) > notAfter) return yield* new ReplyLost({ operation });\n', '', TH),
 'a function that the connection lacks is not noticed': (H, ' && isHeld(connection, operation, effect) ? call', ' ? call', TK),
 'every account gets the lease of the first': (P, 'leaseOf: (_, account) => bridgeLease(bridge, connections, account),', 'leaseOf: (_, account) => ((provider as { kept?: ReturnType<Provider["leaseOf"]> }).kept ??= bridgeLease(bridge, connections, account)),', TP),
 'a sign-out before the write is passed over': (P, 'before?.optional === true && saysNothing(failure)', 'before?.optional === true && (saysNothing(failure) || true)', TK),
 'one call reserved for two reads': (P, 'const times = steps.filter((step) => step.operation === operation).length;', 'const times = 1;', TK),
 'no limits for a bridge': ('apps/engine/src/settings.ts', 'installedIn(recipes, yield* InstalledBridges)', 'installedIn(recipes, (yield* InstalledBridges, new Map()))', TP),
 'a bridge has no name for its accounts': ('apps/engine/src/accounts.ts', 'Option.orElse(recipes.known(integration), () => Option.map(Option.fromUndefinedOr(bridges.get(integration)), ({ name, tools }) => ({ name, tools })))', 'recipes.known(integration)', TP),
}
