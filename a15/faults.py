import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


PROFILES = "apps/engine/src/profiles.ts"
POLICY = "apps/engine/src/policy.ts"
ACCOUNTS = "apps/engine/src/accounts.ts"
T = "bun test --timeout 60000 ./apps/engine/src/grant-actions.test.ts ./packages/core/dispatcher.test.ts ./apps/engine/src/account-turns.test.ts ./apps/engine/src/dispatch.test.ts ./apps/engine/src/account-disconnect.test.ts"

ACT = "apps/engine/src/actions.ts"
PLAT = "apps/engine/src/platform.ts"
TURNS = "apps/engine/src/account-turns.ts"
LIFE = "apps/engine/src/account-lifecycle.ts"
DISPATCH = "apps/engine/src/dispatch.ts"
CORE = "packages/core/dispatcher.ts"

faults = {
    "gone-accounts-left-out-of-the-new-action": [(PROFILES, "accountsAt([...resources, ...absent])", "accountsAt(resources)")],
    "raised-level-reaches-gone-accounts": [(PROFILES, ", ...absent.flatMap((account) => capped(saved, opened, account))]", "]")],
    "new-actions-on-reaches-gone-accounts": [(PROFILES, "tools.filter(({ name }) => !saved.known.includes(name)) : [];", "[] : [];")],
    "accepted-counts-for-a-gone-account": [(PROFILES, "    isAmong(resources, resource)\n      ? added", "    true\n      ? added")],
    "attempts-of-connected-accounts-alone": [(POLICY, "fencedOver(caller, everKnown)", "fencedOver(caller, present)")],
    "gone-account-as-unknown": [(ACCOUNTS, "absent: rows.flatMap(", "absent: [].flatMap(")],
    "tools-of-connected-sites-alone": [(ACCOUNTS, "...others.filter(", "...[].filter(")],
    "disconnect-without-the-mark": [(TURNS, 'if (event !== "Resume") turn.closed = true;', 'if (event === "Pause") turn.closed = true;')],
    "disconnect-gives-no-time": [(TURNS, "Effect.andThen(Effect.timeoutOption(turn.quiet.await, leaveWithin), retire(account))", "retire(account)")],
    "disconnect-waits-a-minute": [(TURNS, "const leaveWithin = Duration.seconds(5);", "const leaveWithin = Duration.seconds(60);")],
    "failed-disconnect-closes": [(TURNS, 'turn.closed = accepted(exit) ? event !== "Resume" : before;', 'turn.closed = event !== "Resume" || before;')],
    "repeated-disconnect-leaves-the-store": [(TURNS, '(step._tag === "Moved" || step._tag === "Unchanged" ? leaving : Effect.void)', '(step._tag === "Moved" ? leaving : Effect.void)')],
    "open-store-as-the-answer": [(LIFE, "logged(account)(stores.retire(account))", "stores.retire(account)")],
    "store-before-the-browser": [(LIFE, "Effect.andThen(lease.retire(account), logged(account)(stores.retire(account)))", "Effect.andThen(logged(account)(stores.retire(account)), lease.retire(account))")],
    "pause-leaves-the-browser": [(TURNS, "Effect.andThen(fork(resting(account, turn)), Effect.timeoutOption(turn.quiet.await, quietWithin))", "Effect.timeoutOption(turn.quiet.await, quietWithin)")],
    "browser-ended-after-a-resume": [(TURNS, "rest(account, () => turn.closed && turn.running === 0)", "rest(account, () => true)")],
    "resting-browser-holds-up-a-disconnect": [(TURNS, "Effect.andThen(turn.quiet.await, rest(account, () => turn.closed && turn.running === 0))", "Effect.andThen(turn.quiet.await, turn.changing.withPermit(rest(account, () => turn.closed && turn.running === 0)))")],
    "former-session-answers": [(DISPATCH, "known.connection >= connection", "connection > 0")],
    "former-session-stays-bound": [(DISPATCH, "          if (former !== undefined && Exit.isSuccess(former)) yield* former.value.close;\n", "")],
    "next-session-beside-a-running-write": [(DISPATCH, "running.withPermits(callsAtOnce)(Scope.close(scope, Exit.void))", "Scope.close(scope, Exit.void)")],
    "signed-out-before-the-receipt": [(CORE, "        const { live, token } = binding.task;\n        if (binding.signedOut !== true && ", "        if (binding.signedOut === true) return yield* Effect.fail(signedOut);\n        const { live, token } = binding.task;\n        if (")],
    "signed-out-behind-the-limit": [(CORE, "        if (Result.isFailure(admitted)) return yield* Effect.andThen(usable(binding), ", "        if (Result.isFailure(admitted)) return yield* Effect.andThen(unpaused, ")],
    "signed-out-starts-a-browser": [(CORE, "        const unusable = yield* Effect.result(usable(binding));\n", "        const unusable = yield* Effect.result(unpaused);\n")],
    "result-of-a-write-withheld": [(CORE, "isWrite(binding) && Result.isSuccess(result) ? session.afterSend : session.authorities", "session.authorities")],
    "read-of-a-gone-account-answers": [(CORE, "isWrite(binding) && Result.isSuccess(result) ? session.afterSend : session.authorities", "Result.isSuccess(result) ? session.afterSend : session.authorities")],
    "unsent-write-of-a-gone-account-as-paused": [(CORE, "isWrite(binding) && Result.isSuccess(result) ? session.afterSend : session.authorities", "isWrite(binding) ? session.afterSend : session.authorities")],
    "result-of-a-write-without-its-grant": [(CORE, "isWrite(binding) && Result.isSuccess(result) ? session.afterSend : session.authorities", "isWrite(binding) && Result.isSuccess(result) ? () => Effect.void : session.authorities")],
    "result-for-connected-accounts-alone": [(DISPATCH, "{ authorities: fenced, afterSend }", "{ authorities: fenced, afterSend: fenced }")],
    "mark-stays-after-the-disconnect": [(TURNS, "            turn.closed = false;\n", "")],
    "gone-account-counts-as-open": [(DISPATCH, "enrolled.some((held) => held.account === account && held.connection === connection && !held.paused)", "!enrolled.some((held) => held.account === account && held.paused)")],
    "disconnect-leaves-no-entry": [(ACT, 'recorded(disconnectAccount(account), changedAccount, (outcome) => ({ action: "account disconnect", target: account, outcome }))', "disconnectAccount(account)")],
    "store-of-a-gone-account-stays-open": [(PLAT, 'state.handles.retire(account, "Disconnected")', "Effect.void")],
    "unread-registry-opens-the-stores": [(PLAT, "    read && mirror._tag", "    mirror._tag")],
}

saved = 'bun test --timeout 120000 ./apps/engine/src/saved-accounts.test.ts -t "a registry that cannot be read|the person of a removed account"'
tests_of = {"store-of-a-gone-account-stays-open": saved, "unread-registry-opens-the-stores": saved}

if os.environ.get("ONLY"):
    faults = {name: faults[name] for name in os.environ["ONLY"].split(",")}
    T = saved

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
    run = sh(tests_of.get(name, T))
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
