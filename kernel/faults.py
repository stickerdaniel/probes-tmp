D = './packages/core/dispatcher.test.ts -t "a lease"'
E = './apps/engine/src/dispatch.test.ts -t "a lease checks its own call"'
K = "packages/core/kernel.ts"
U = "unpaused: Effect.andThen(whileOpen(Effect.void), over),"
F = {
    "the check leaves out the pause": (K, U, "unpaused: over,", D),
    "the check leaves out mark and cooldown": (K, U, "unpaused: whileOpen(Effect.void),", D),
    "the check leaves out the cooldown": (K, U, "unpaused: Effect.andThen(whileOpen(Effect.void), unmarked),", D),
    "a denied origin has another class": ("packages/core/refusals.ts", 'return { _tag: "OriginDenied" };', 'return { _tag: "Redirected" };', D),
    "the lease gets an empty check": ("apps/engine/src/dispatch.ts", ".acquire(origin, check)", ".acquire(origin, { unpaused: Effect.void })", E),
}
