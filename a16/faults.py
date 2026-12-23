import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv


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
T = "bun test --timeout 120000 ./packages/core/account.test.ts ./packages/mirror/lifetime.test.ts ./apps/engine/src/account-data.test.ts ./apps/engine/src/account-delete.test.ts"
KEYS = "        const keys = yield* Effect.forEach(generations"
FILES = "        const files = yield* Effect.result(removedFiles(() => mirrorFiles"

faults = {
    "key-stays-with-a-held-file": [(ERASE, KEYS, "        yield* Effect.fromResult(files);\n" + KEYS)],
    "files-stay-with-a-locked-key": [(ERASE, FILES, "        yield* removedKey(scope.account, scope.generation);\n" + FILES)],
    "one-held-file-keeps-the-others": [(ERASE, "Effect.result(Effect.try({ try: () => rmSync(file), catch: heldBy }))", "Effect.map(Effect.try({ try: () => rmSync(file), catch: heldBy }), Result.succeed)")],
    "person-of-an-erased-account-stays": [(ERASERS, "      yield* fence.forgotten(account);\n", "")],
    "account-stays-after-its-last-class": [(ERASERS, '      yield* apply(account, { _tag: "Erase" });\n', "")],
    "account-closed-beside-kept-data": [(ERASERS, "if (retained.length === 0) {", "if (retained.length < 2) {")],
    "account-closed-beside-a-kept-key": [(PLAT, "yield* held ? eraser.left(account) : closedWhenEmpty(", "yield* closedWhenEmpty(")],
    "start-leaves-an-empty-account": [(DAEMON, "for (const account of yield* fence.erasedOnce)", "for (const account of (yield* fence.erasedOnce).slice(0, 0))")],
    "rotation-fails-the-deletion": [(PLAT, 'error.reason === "Disconnected" ? Effect.succeed', "false ? Effect.succeed")],
    "folder-of-an-earlier-sign-in-stays": [(ERASERS, ", ...(yield* Effect.orDie(fence.removals))]", "]")],
    "deletion-keeps-the-number": [(MACHINE, '    case "Delete":\n      return moved({ ...account, connection: account.connection + 1 });', '    case "Delete":\n      return moved(account);')],
    "connected-account-loses-its-data": [(MACHINE, '      return refused("connected");', "      return moved(account);")],
    "erased-account-as-an-old-number": [(REGISTRY, '          if (held._tag === "Erased") return voided("erased");\n', "")],
    "erased-account-stays-in-the-list": [(ACCOUNTS, '(state === "erased" ? [] : [{ ...row, state }])', "[{ ...row, state }]")],
    "attempts-of-an-erased-account-lost": [(ACCOUNTS, "  const rows = yield* ever;\n", '  const rows = (yield* ever).filter(({ state }) => state !== "erased");\n')],
    "deletion-without-the-right": [(ACTIONS, "  Effect.gen(function* () {\n    yield* managed(account);\n    const answer", "  Effect.gen(function* () {\n    const answer")],
    "key-without-a-store-stays": [(ERASE, "if (retained.length > 0) return retained;", "if (retained.length >= 0) return retained;")],
    "locked-key-without-a-store-closes-the-account": [(ERASE, "onFailure: () => [mirrorClass] });", "onFailure: () => [] });")],
    "refused-sign-in-without-its-account": [("packages/mirror/fence.ts", "account: row.former === null ? null : row.account", "account: null")],
    "class-named-twice-is-taken": [("packages/contracts/account-data.ts", ".check(Schema.isUnique())", "")],
    "activity-without-the-held-classes": [(ACT, "asked: request.classes, outcome", "asked: [], outcome")],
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
