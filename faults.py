E = "apps/engine/src/"
CO, SC, TV, CLI, RE = E + "connect.ts", E + "step-command.ts", E + "typed-value.ts", "packages/actions/cli.ts", "packages/actions/registry.ts"
def t(n): return ' apps/engine/test/bridge/command.test.ts -t "%s"' % n
value, secret = [" apps/engine/test/bridge/command-%s.test.ts" % n for n in ("value", "secret-stdin")]
forms = t("every other form")
F = {
 "failure-map-on-every-failure": (CLI, "exits !== undefined && failure instanceof ActionFailed ?", "exits !== undefined ?", t("F4, F6 and F7")),
 "exit-map-dropped": (CLI, "return exits?.reply(result) ?? 0;", "return 0;", t("R1")),
 "value-through-the-drained-stream": (TV, "new tty.ReadStream(stdin).setRawMode(true)", "process.stdin.setRawMode(true)", value),
 "value-read-as-a-block": (TV, "pipedUntil(1, (last) => last === 0x0a)", "pipedUntil(64, () => true)", value),
 "step-value-without-its-own-check": (CO, "const { open, fields } = yield* asking(held, step);", "const { open, fields } = asksIn(held, step) ?? { open: undefined, fields: [] };\n        if (open === undefined) return { held, step };", t("F8a")),
 "no-value-beside-input": (SC, "if (values !== undefined) return", 'if (values !== undefined && !process.argv.includes("--input")) return', value),
 "line-break-stays": (TV, '.replace(/\\r?\\n$/u, "")', "", secret),
 "secret-read-as-a-line": (TV, "pipedUntil(4_096, () => false)", "pipedUntil(1, (last) => last === 0x0a)", secret),
 "value-in-the-output": (SC, "if (values !== undefined) return", 'for (const value of values ?? []) yield* Console.error((yield* Effect.promise(() => import("effect"))).Redacted.value(value));\n      if (values !== undefined) return', value),
 "kind-of-the-step-unchecked": [(SC, "if (secretStdin && !secret) return undefined;", "", secret), (SC, "secret !== secretStdin", "secret && !secretStdin")],
 "flag-beside-input-taken": (CLI, "given.switches[secretWord] === true && Option.isSome(given.input)", "given.switches[secretWord] === undefined", secret),
 "secret-from-any-pipe": (SC, "fields.length > 1 || secret !== secretStdin", "fields.length > 1", value),
 "failure-exits-with-7": (RE, "failure: 1 },\n  secretStdin", "failure: 7 },\n  secretStdin", forms),
 "expired-as-refused": (RE, "expired: 3, refused: 4", "expired: 4, refused: 4", forms),
 "read-by-any-follow": (SC, "reply.step.id !== input.step ||", "", forms),
 "other-person-accepted": (CO, 'case "Other":\n          return refused({ _tag: "AccountIdentityMismatch" });', 'case "Other":\n          return { _tag: "Proven", person: personOf(integration, identity) };', forms),
 "unknown-person-not-asked": (CO, "if (identity === undefined) return yield* Effect.fail(unverified);", "if (identity === undefined) return yield* Effect.fail(sessionUnavailable);", forms),
}
