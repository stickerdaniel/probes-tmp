import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv


faults = {name: edits for name, edits in faults.items() if "old-number" in name or "repair" in name}

def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


ERASE = "packages/mirror/erase.ts"
ERASERS = "apps/engine/src/account-erasers.ts"
DAEMON = "apps/engine/src/daemon.ts"
PLAT = "apps/engine/src/platform.ts"
MACHINE = "packages/core/account.ts"
REGISTRY = "apps/engine/src/account-registry.ts"
ACCOUNTS = "apps/engine/src/accounts.ts"
ACTIONS = "apps/engine/src/account-actions.ts"
ACT = "apps/engine/src/actions.ts"
FENCE = "packages/mirror/fence.ts"
DATA = "apps/engine/src/account-data.ts"
REPORTS = "packages/actions/reports.ts"
CONNECT = "apps/engine/src/connect.ts"
ENGINE = "apps/engine/src/engine.ts"
SAVED = "apps/engine/src/saved-accounts.ts"
ENDED = "            if (!(yield* isKept(account))) yield* connects.ended(account);\n"
AGAIN = "            if (!(yield* isKept(account)) && (yield* connects.repairs(account))) return undefined;\n"
STEP = '          yield* registry.apply(account, { _tag: state === "deleting" ? "Forget" : "Erase" });\n'
T = "bun test --timeout 120000 ./packages/core/account.test.ts ./packages/mirror/lifetime.test.ts ./apps/engine/src/account-data.test.ts ./apps/engine/src/account-delete.test.ts ./packages/actions/reports.test.ts ./apps/engine/src/account-delete-repair.test.ts"
KEYS = "      const keys = yield* Effect.forEach(generations"
FILES = "      const files = yield* Effect.result(removedFiles(() => mirrorFiles"

faults = {
    "key-stays-with-a-held-file": [(ERASE, KEYS, "      yield* Effect.fromResult(files);\n" + KEYS)],
    "files-stay-with-a-locked-key": [(ERASE, FILES, "      yield* removedKey(scope.account, scope.generation);\n" + FILES)],
    "one-held-file-keeps-the-others": [(ERASE, "Effect.result(Effect.try({ try: () => rmSync(file), catch: heldBy }))", "Effect.map(Effect.try({ try: () => rmSync(file), catch: heldBy }), Result.succeed)")],
    "person-of-an-erased-account-stays": [(ERASERS, "          yield* fence.forgotten(account);\n", "")],
    "folder-lost-with-its-person": [(FENCE, "FROM identity WHERE account = ${account} ON CONFLICT", "FROM identity WHERE account IS NULL ON CONFLICT")],
    "account-stays-after-its-last-class": [(ERASERS, STEP, '          if (state === "deleting") yield* registry.apply(account, { _tag: "Forget" });\n')],
    "deleting-account-stays-disconnected": [(ERASERS, STEP, '          if (state === "erased") yield* registry.apply(account, { _tag: "Erase" });\n')],
    "account-closed-beside-kept-data": [(ERASERS, "if (retained.length > 0) return", "if (retained.length > 1) return")],
    "account-closed-beside-a-held-class": [(ERASERS, "open.length > 0 || classes.length > 0 ?", "classes.length > 0 ?")],
    "locked-key-without-a-store-closes-the-account": [(ERASERS, "open.length > 0 || classes.length > 0 ?", "open.length > 0 ?")],
    "key-without-a-store-stays": [(ERASERS, "const lastKey = open.length > 0 ? [] : (yield* erase(account, [mirrorClass])).map(resultOf);", "const lastKey: ReadonlyArray<ClassResult> = [];")],
    "locked-service-is-asked-for-the-key": [(ERASERS, 'keyring._tag === "Ready" ? removedWith', "true ? removedWith")],
    "no-further-try-in-the-same-run": [(DATA, "Effect.forever(round)", "Effect.void")],
    "one-further-try-alone": [(DATA, "      if ((yield* pending).length > 0) yield* held.open;\n", "")],
    "deletion-does-not-start-the-tries": [(DATA, "Effect.ensuring(stores.erase(account, classes), held.open)", "stores.erase(account, classes)")],
    "failed-deletion-does-not-start-the-tries": [(DATA, "Effect.ensuring(stores.erase(account, classes), held.open)", "Effect.tap(stores.erase(account, classes), () => held.open)")],
    "store-of-a-repeated-sign-in-stays": [(ERASE, "account !== scope.account || store === null", "store !== null || store === null")],
    "start-leaves-an-empty-account": [(DAEMON, "for (const account of yield* fence.erasures)", "for (const account of (yield* fence.erasures).slice(0, 0))")],
    "rotation-fails-the-deletion": [(ERASERS, 'error.reason === "Disconnected" ? Effect.succeed', "false ? Effect.succeed")],
    "folder-of-an-earlier-sign-in-stays": [(ERASERS, ", ...(yield* Effect.orDie(fence.removals))]", "]")],
    "deletion-keeps-the-number": [(MACHINE, '    case "Delete":\n      return moved({ ...account, connection: account.connection + 1 });', '    case "Delete":\n      return moved(account);')],
    "connected-account-loses-its-data": [(MACHINE, '      return refused("connected");', "      return moved(account);")],
    "erased-account-as-an-old-number": [(REGISTRY, ' || held._tag === "Erased") return voided("erased");', ') return voided("erased");')],
    "deleting-account-as-an-old-number": [(REGISTRY, 'if (held._tag === "Deleting" || held._tag', "if (held._tag")],
    "deleting-account-reads-as-disconnected": [(ACCOUNTS, '      return "deleting";', '      return "disconnected";')],
    "erased-account-stays-in-the-list": [(ACCOUNTS, '(state === "erased" ? [] : [{ ...row, state }])', "[{ ...row, state }]")],
    "attempts-of-an-erased-account-lost": [(ACCOUNTS, "  const rows = yield* ever;\n", '  const rows = (yield* ever).filter(({ state }) => state !== "erased");\n')],
    "deletion-without-the-right": [(ACTIONS, "  Effect.gen(function* () {\n    yield* managed(account);\n    const answer", "  Effect.gen(function* () {\n    const answer")],
    "refused-sign-in-without-its-account": [("packages/mirror/fence.ts", "account: row.former === null ? null : row.account", "account: null")],
    "class-named-twice-is-taken": [("packages/contracts/account-data.ts", ".check(Schema.isUnique())", "")],
    "activity-without-the-held-classes": [(ACT, "asked: request.classes, outcome", "asked: [], outcome")],
    "deletion-reads-as-a-kept-account": [(REPORTS, 'const next = state === "deleting" ? ', "const next = false ? ")],
    "locked-key-reads-as-the-messages": [(REPORTS, '(name === "mirror" && cause === "locked" ? "the key of the stored messages" : dataName(name))', "dataName(name)")],
    "deletion-does-not-wait-for-a-disconnect": [(SAVED, "clearing((left) => turns.inTurn(account, Effect.andThen(Effect.uninterruptible(settled(account, left)), work)));", "clearing((left) => Effect.andThen(Effect.uninterruptible(settled(account, left)), work));")],
    "repair-runs-on-beside-the-deletion": [(DATA, ENDED, ""), (DATA, AGAIN, "")],
    "repair-before-the-turn-is-not-seen": [(DATA, AGAIN, "")],
    "repair-of-a-connected-account-is-ended": [(DATA, ENDED, "            yield* connects.ended(account);\n")],
    "deletion-does-not-know-the-repairs": [(ENGINE, "Layer.provideMerge(layerAccountData, layerConnects)", "Layer.merge(layerAccountData, layerConnects)")],
    "repair-of-a-deleting-account-starts": [(CONNECT, "      yield* remaining(row);\n      const { integration }", "      const { integration }")],
    "repair-does-not-look-after-the-turn": [(CONNECT, "        if (row !== undefined) yield* remaining(row);\n", "")],
    "repair-beside-an-open-deletion": [(CONNECT, "if ((yield* fence.use((held) => held.pending)).some((held) => held.account === account)) return", "if (false) return")],
    "repair-with-an-old-number-opens-a-window": [(CONNECT, "if (row?.held?.connection !== connection) return", "if (false) return")],
    "reason-of-a-refused-repair-is-lost": [(CONNECT, "isFailing(event) && !isNamed(event)", "isFailing(event)")],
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
