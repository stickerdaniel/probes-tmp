import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


CORE = "packages/core/dispatcher.ts"
TURNS = "apps/engine/src/account-turns.ts"
ACCOUNTS = "apps/engine/src/account-actions.ts"
ENGINE = "apps/engine/src/engine.ts"
DISPATCH = "apps/engine/src/dispatch.ts"
ACT = "apps/engine/src/actions.ts"
REGISTRY = "packages/actions/registry.ts"
SETTINGS = "apps/engine/src/settings-actions.ts"
T = "bun test --timeout 60000 ./packages/core/dispatcher.test.ts ./apps/engine/src/account-turns.test.ts ./apps/engine/src/account-pause.test.ts ./apps/engine/src/catalog-actions.test.ts ./apps/engine/src/dispatch.test.ts"

faults = {
    "stored-answer-while-paused": [(CORE, "const unpaused = isWrite(binding) ? Effect.void : Effect.mapError(whileOpen(Effect.void), catalogErrorOf);", "const unpaused = Effect.void;")],
    "receipt-refused-while-paused": [(CORE, "const unpaused = isWrite(binding) ? Effect.void : Effect.mapError(whileOpen(Effect.void), catalogErrorOf);", "const unpaused = Effect.mapError(whileOpen(Effect.void), catalogErrorOf);")],
    "no-check-before-the-marker": [(CORE, "            whileOpen(\n              handedOff(", "            ((work) => work)(\n              handedOff(")],
    "no-check-before-the-preparation": [(CORE, "prepare: (request) => whileOpen(inner.prepare(request))", "prepare: (request) => inner.prepare(request)")],
    "no-check-before-a-read": [(CORE, "read: (request) => whileOpen(read(request))", "read: (request) => read(request)")],
    "no-check-before-the-browser": [(CORE, "whileOpen(lease.acquire(binding.origin))", "lease.acquire(binding.origin)")],
    "check-on-the-answer-of-a-write": [(CORE, "write: pass(inner.write, true) };", "write: (request) => Effect.tap(pass(inner.write, true)(request), () => whileOpen(Effect.void)) };")],
    "mark-after-the-store": [(TURNS, '          if (event === "Pause") turn.closed = true;\n', "")],
    "mark-stays-after-a-failure": [(TURNS, 'accepted(exit) ? event === "Pause" : before', 'event === "Pause"')],
    "failed-pause-opens": [(TURNS, 'accepted(exit) ? event === "Pause" : before', 'accepted(exit) && event === "Pause"')],
    "resume-leaves-the-mark": [(TURNS, 'accepted(exit) ? event === "Pause" : before', 'accepted(exit) ? turn.closed : before')],
    "answer-before-the-last-request": [(TURNS, "Effect.tap(changing(account, turn, \"Pause\"), () => Effect.timeoutOption(turn.quiet.await, quietWithin))", 'changing(account, turn, "Pause")')],
    "store-after-the-wait": [(TURNS, "Effect.tap(changing(account, turn, \"Pause\"), () => Effect.timeoutOption(turn.quiet.await, quietWithin))", 'Effect.andThen(Effect.sync(() => (turn.closed = true)), Effect.andThen(Effect.timeoutOption(turn.quiet.await, quietWithin), changing(account, turn, "Pause")))')],
    "wait-without-a-limit": [(TURNS, "Effect.timeoutOption(turn.quiet.await, quietWithin)", "turn.quiet.await")],
    "one-turn-for-all-accounts": [(TURNS, "    const known = turns.get(account);\n", '    account = "";\n    const known = turns.get(account);\n')],
    "one-request-counts-for-all": [(TURNS, "if (turn.running === 0) turn.quiet.openUnsafe();", "turn.quiet.openUnsafe();")],
    "stored-state-ignored": [(TURNS, "if (stored || turn.closed)", "if (turn.closed)")],
    "engine-without-the-turns": [(ENGINE, "layerAccounts, layerAccountTurns, layerSettings", "layerAccounts, layerSettings")],
    "dispatcher-without-the-check": [(DISPATCH, ", whileOpen: turns.whileOpen(enrolled.account, pausedNow(enrolled.account)) })", " })")],
    "right-of-a-reader": [(SETTINGS, "!managesAccount(grant, yield* resources, account)", "(yield* resources).length === 0")],
    "client-learns-of-a-left-account": [(ACCOUNTS, 'unknownAccount(account, "/effectiveFor/account") : grantDenied', 'unknownAccount(account, "/effectiveFor/account") : unknownAccount(account, "/effectiveFor/account")')],
    "effective-for-every-account": [(ACCOUNTS, "yield* visibleTo(yield* known)", "yield* known")],
    "signed-out-as-available": [(ACCOUNTS, 'held.state === "active" ?', 'held.state === "active" || held.state === "signedOut" ?')],
    "text-of-any-length-recorded": [(REGISTRY, "Schema.String.check(Schema.isMaxCodePoints(12))", "Schema.String")],
    "pause-not-recorded": [(ACT, '"account pause": ({ account }) => recorded(pauseAccount(account), changedAccount, (outcome) => ({ action: "account pause", target: account, outcome })),', '"account pause": ({ account }) => pauseAccount(account),')],
    "resume-recorded-as-pause": [(ACT, '(outcome) => ({ action: "account resume", target: account, outcome })', '(outcome) => ({ action: "account pause", target: account, outcome })')],
    "resume-answers-active": [(ACCOUNTS, "state: stateOf(step.account) });", 'state: stateOf(step.account) === "paused" ? "paused" : "active" });')],
}

wrong = [(name, path, read(path).count(old)) for name, edits in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


control = sh(T)
print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
missed = [] if control.returncode == 0 else ["control"]
for name, edits in faults.items():
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(T)
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
