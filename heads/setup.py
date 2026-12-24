import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
ACT = "apps/engine/src/actions.ts"
SETUP = "apps/engine/src/client-setup.ts"
CONF = "apps/engine/src/clients/configurator.ts"
DAEMON = "apps/engine/src/daemon.ts"
PROFILES = "apps/engine/src/profiles.ts"
LIFE = "packages/mirror/lifetime.ts"
CRED = "packages/mirror/credential.ts"
SET = "bun test --timeout 30000 ./apps/engine/src/client-setup.test.ts"
READS = "bun test --timeout 60000 ./apps/engine/src/client-profiles.test.ts -t 'an account last answered a profile'"
OPEN = "bun test --timeout 60000 ./packages/mirror/lifetime.test.ts -t 'opening names'"
LAYER = "bun test --timeout 60000 ./apps/engine/src/clients/layer.test.ts"
STORES = "bun test --timeout 60000 ./apps/engine/test/stores.test.ts"
REG = "bun test --timeout 60000 ./apps/engine/src/clients/registration.test.ts"

faults = {
    "opening-forgets-a-failure": (OPEN, [(LIFE, "if (!Exit.hasInterrupts(exit)) openings.set", "if (Exit.isSuccess(exit)) openings.set")]),
    "opening-is-the-state-of-the-handle": (SET, [(LIFE, "? last.state : \"unknown\";", "? \"ready\" : \"unknown\";")]),
    "opening-of-an-earlier-epoch": (OPEN, [(LIFE, "return state?._tag === \"Open\" && last?.key === keyText({ account, generation: state.generation, epoch: state.epoch }) ? last.state", "return state?._tag === \"Open\" && last !== undefined ? last.state")]),
    "opening-ignores-a-lock": (OPEN, [(LIFE, "if (state?._tag === \"Retired\" && state.reason === \"Locked\") return \"locked\";", "")]),
    "a-damaged-store-ends-the-answer": (SET, [("packages/actions/clients.ts", '"key_missing", "unreadable", "unknown"', '"key_missing", "unknown"')]),
    "missing-key-reads-locked": (OPEN, [(CRED, "error.reason === \"KeyMissing\") return \"key_missing\";", "error.reason === \"KeyMissing\") return \"locked\";")]),
    "setup-answers-an-assistant": (SET, [(ACT, "(caller._tag === \"Owner\" ? showSetup : Effect.fail(grantDenied))", "(caller._tag === \"Owner\" ? showSetup : showSetup)")]),
    "setup-waits-for-the-register": (SET, [(SETUP, "  Effect.timeoutOption(within),\n", "  Effect.map(Option.some),\n")]),
    "setup-fails-with-the-register": (SET, [(SETUP, "  Effect.orElseSucceed(() => Option.none()),\n", "")]),
    "register-failure-reads-as-no-account": (SET, [(SETUP, "Effect.orElseSucceed(() => Option.none())", "Effect.orElseSucceed(() => Option.some([]))")]),
    "closed-register-reads-unknown": (SET, [(SETUP, "return storeStateOf(Exit.fail(mirror.cause), true);", "return \"unknown\";")]),
    "signed-out-reads-unknown": (SET, [(SETUP, "state === \"signedOut\"", "state === \"paused\"")]),
    "setup-opens-the-stores": (SET, [(SETUP, "  const mirror = yield* mirrorSeen;\n", "  const mirror = yield* mirrorSeen;\n  if (mirror._tag === \"Started\") yield* Effect.forEach(known, ({ account }) => Effect.exit(mirror.handles.borrow(account, () => Effect.void)));\n")]),
    "entry-of-another-installation-reads-valid": (SET, [(CONF, "commandOf(entry) === settings.command && argumentAfter(entry, \"--installation\") !== installation", "commandOf(entry) === settings.command && argumentAfter(entry, \"--installation\") === undefined")]),
    "broken-file-reads-absent": (REG, [(CONF, "if (decoded._tag === \"Invalid\") return unknownRegistration;", "if (decoded._tag === \"Invalid\") return { state: \"absent\" as const };")]),
    "a-disconnected-profile-reads-changed": (SET, [(SETUP, "Effect.map(profiles.find(profile), Option.isSome)", "Effect.map(profiles.find(profile), Option.exists(({ disconnected }) => disconnected !== true))")]),
    "an-own-value-reads-changed": (REG, [(CONF, "!isOwn(decoded.entry)", "fingerprintOf(decoded.entry) !== (yield* intended(client, named)).fingerprint")]),
    "a-switched-off-entry-reads-valid": (REG, [(CONF, "  !isSwitchedOff(entry) && commandOf(entry) === command", "  commandOf(entry) === command")]),
    "gone-profile-reads-valid": (REG, [(CONF, " || !(yield* admits(named))", "")]),
    "raw-entry-in-the-answer": (REG, [(CONF, "return { state: \"valid\" as const, profile: named };", "return { state: \"valid\" as const, profile: named, file: contents.text };")]),
    "grok-entry-reads-valid": (SET, [("packages/actions/clients.ts", '    unsupported: { through: "2.0.25" },\n', "")]),
    "grok-entry-with-a-read-needs-a-version": (SET, [(SETUP, "Option.exists(held, ({ answeredAt }) => answeredAt !== undefined)", "Option.exists(held, ({ usedAt }) => usedAt !== undefined)")]),
    "hanging-file-has-no-limit": (REG, [(CONF, "      Effect.timeoutOption(registrationWithin),\n", "      Effect.map(Option.some),\n")]),
    "limit-interrupts-the-opening": (LAYER, [(SETUP, "  const opening = yield* Effect.forkDetach(Effect.option(yield* ClientConfigurator));\n  return Option.flatten(yield* Effect.timeoutOption(Fiber.join(opening), within));", "  return Option.flatten(yield* Effect.timeoutOption(Effect.option(yield* ClientConfigurator), within));")]),
    "opening-has-no-limit": (LAYER, [(SETUP, "Option.flatten(yield* Effect.timeoutOption(Fiber.join(opening), within))", "yield* Fiber.join(opening)")]),
    "read-opens-after-an-unlock": (STORES, [("apps/engine/src/storage-actions.ts", "export const mirrorSeen = Effect.flatMap(Effect.serviceOption(Mirror)", "export const mirrorSeen = Effect.andThen(Effect.flatMap(Effect.serviceOption(DeviceStores), Option.match({ onNone: () => Effect.void, onSome: ({ resume }) => resume })), Effect.flatMap(Effect.serviceOption(Mirror)"), ("apps/engine/src/storage-actions.ts", "onSome: ({ current }) => current }));\n\nconst mirrorState", "onSome: ({ current }) => current })));\n\nconst mirrorState")]),
    "step-keeps-the-old-profile": (REG, [(CONF, "profile: chosen, step: argumentsStep(client, yield* intended(client, chosen))", "profile: String(named), step: argumentsStep(client, yield* intended(client, String(named)))")]),
    "read-time-moves-with-any-message": (READS, [(PROFILES, "onSome: (named) => ({ label: named }) }), usedAt }))))", "onSome: (named) => ({ label: named }) }), usedAt, answeredAt: usedAt }))))")]),
    "every-answer-counts": (READS, [(DAEMON, "(observation === undefined && attemptId === undefined ? Effect.void : answered)", "(observation === undefined && attemptId === undefined ? answered : answered)")]),
    "a-confirmed-write-does-not-count": (READS, [(DAEMON, "(observation === undefined && attemptId === undefined ? Effect.void : answered)", "(observation === undefined ? Effect.void : answered)")]),
    "a-write-without-an-answer-counts": (READS, [(DAEMON, "Effect.tap(Effect.provideService(dispatcher.dispatch(call), Principal, actingAs(profile)), ", "Effect.tap(Effect.tapError(Effect.provideService(dispatcher.dispatch(call), Principal, actingAs(profile)), (error) => (JSON.stringify(error).includes(\"OutcomeUnknown\") ? answered : Effect.void)), ")]),
    "local-answer-does-not-count": (READS, [(DAEMON, "(observation === undefined && attemptId === undefined ? Effect.void : answered)", "(observation?.source !== \"live\" && attemptId === undefined ? Effect.void : answered)")]),
    "one-limit-for-all-sessions": (READS, [(DAEMON, "    const answersOf = (profile: string) => {\n      let last: number | undefined;\n", "    let last: number | undefined;\n    const answersOf = (profile: string) => {\n")]),
    "every-read-is-written": (READS, [(DAEMON, "if (last !== undefined && at - last < useInterval) return Effect.void;", "")]),
    "assistant-sees-the-read-time": (READS, [(ACT, ".map(({ answeredAt: _answeredAt, ...profile }) => profile)", "")]),
}


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, (_, edits) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


if os.name == "nt":
    READS_ON = READS.replace("'", '"')
    OPEN_ON = OPEN.replace("'", '"')
else:
    READS_ON, OPEN_ON = READS, OPEN
command = {SET: SET, REG: REG, LAYER: LAYER, STORES: STORES, READS: READS_ON, OPEN: OPEN_ON}

missed = []
for name in (SET, REG, LAYER, STORES, READS, OPEN):
    control = sh(command[name])
    print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
    if control.returncode != 0 or re.search(r"^\s*0 pass", control.stdout + control.stderr, re.M):
        missed.append(f"control {name}")
        print((control.stdout + control.stderr)[-3000:], flush=True)
for name, (test, edits) in faults.items():
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(command[test])
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
