import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
A = "apps/desktop/src/effect/App.ts"
C = "apps/desktop/src/effect/connecting.ts"
E = "packages/contracts/errors.ts"
D = "packages/core/dispatcher.ts"
N = "apps/engine/src/dispatch.ts"
P = "apps/desktop/src/effect/pages/Account.ts"
SIDE, GATE = "sidebar.e2e.ts", "gate.e2e.ts"
ERR, DIS, OUT, ROU = "packages/contracts/errors.test.ts", "packages/core/dispatcher.test.ts", "apps/engine/src/signed-out.test.ts", "apps/desktop/src/effect/routes.test.ts"
RULE = "(needsPerson(held.state) ? [{ ...held, state: held.state }] : [])"
END = "return Effect.mapError(Effect.provideContext(Effect.andThen(verified(tool, effect), isWrite(binding) ? running : Effect.andThen(unpaused, running)), context), named);"
VERIFIED = "Effect.catch(verified(tool, effect, isWrite(binding) && Result.isSuccess(result) ? session.afterSend : session.authorities), (refusal) => withheld(claim, Effect.fail(refusal)))"
faults = {
    "a-check-is-not-counted": ([(C, RULE, '(held.state === "signedOut" ? [{ ...held, state: held.state }] : [])')], SIDE, "have their number beside"),
    "every-account-is-counted": ([(A, "count: inNeed(known).length", "count: known.accounts?.length ?? 0")], SIDE, "have their number beside"),
    "the-number-stays-on-accounts": ([(A, 'item.tag === "Accounts" && model.needs > 0\n', 'item.tag === "Accounts" && section === "Accounts" && model.needs > 0\n')], SIDE, "have their number beside"),
    "old-accounts-count-after-a-failed-read": ([(C, "accounts === null || unread !== null ? [] : accounts.flatMap", "accounts === null ? [] : accounts.flatMap")], SIDE, "lose the number once"),
    "the-number-has-no-words": ([(A, '"aria-describedby": item.tag === "Accounts" && model.needs > 0 ? needsId : undefined', '"aria-describedby": undefined')], SIDE, "lose the number once"),
    "the-opener-keeps-its-name": ([(A, "openerName(shown ? 0 : model.needs)", "openerName(0)")], SIDE, "put a dot on the closed opener"),
    "the-dot-stays-in-the-open-sidebar": ([(A, "shown || model.needs === 0", "model.needs === 0")], SIDE, "leave the opener with the dot"),
    "the-dot-opens-accounts": ([(A, "return $.evolve({ sidebar: next.sidebar, apps: next.apps }).run(persist(next));", "const changed = $.evolve({ sidebar: next.sidebar, apps: next.apps }).run(persist(next));\n        return open && $.model.needs > 0 ? changed.run(Navigate.make({ href: accounts.href, replace: false }).pipe(Command.asNoop)) : changed;")], SIDE, "leave the opener with the dot"),
    "the-text-has-no-link": ([(E, "account === undefined ? [] : engineText(`This link", "account !== undefined ? [] : engineText(`This link")], ERR, "is named by"),
    "the-field-is-required": ([(E, "    SignedOut: { account: Schema.optionalKey(Schema.String) },", "    SignedOut: { account: Schema.String },")], ERR, "is named by"),
    "the-link-leads-elsewhere": ([(E, "`ownmcp://accounts/${encodeURIComponent(selector)}`", "`ownmcp://account/${encodeURIComponent(selector)}`")], ROU, "names the account"),
    "the-link-is-not-escaped": ([(E, "`ownmcp://accounts/${encodeURIComponent(selector)}`", "`ownmcp://accounts/${selector}`")], ROU, "names the account"),
    "the-engine-names-no-account": ([(D, END, END.replace("Effect.mapError(", "", 1).replace(", named);", ";"))], DIS, "names the account, and a grant revoked"),
    "a-check-names-no-account": ([(D, '(error._tag === "SignedOut" || error._tag === "AccountCheckpoint" ? { ...error, account', '(error._tag === "SignedOut" ? { ...error, account')], DIS, "names the account, and a grant revoked"),
    "a-right-that-ended-still-names-it": ([(D, VERIFIED, 'Result.isFailure(result) && (result.failure._tag === "SignedOut" || result.failure._tag === "AccountCheckpoint") ? Effect.void : ' + VERIFIED)], DIS, "names the account, and a grant revoked"),
    "an-assistant-without-the-right-learns-it": ([(D, "const verified = (tool: string, effect: Access, rights = session.authorities): Effect.Effect<void, ToolResultError> =>\n      Effect.mapError(", "const verified = (tool: string, effect: Access, rights = session.authorities): Effect.Effect<void, ToolResultError> =>\n      Effect.andThen(Effect.mapError(unmarked, catalogErrorOf), Effect.mapError("), (D, '(error) => (error._tag === "Expired" ? storeLocked : grantDenied));', '(error) => (error._tag === "Expired" ? storeLocked : grantDenied)));')], OUT, "with a link to the account"),
    "every-account-in-need-is-named": ([(N, "          explained(tool, chosen, afterSend),\n", "          explained(tool, chosen, afterSend),\n          Effect.catch((error) => (error._tag === \"SignedOut\" || error._tag === \"AccountCheckpoint\" ? Effect.flatMap(Effect.orElseSucceed(known, () => []), (rows) => Effect.fail({ ...error, account: rows.filter((row) => markOf(row.held) !== undefined).map((row) => row.account).join(\", \") })) : Effect.fail(error))),\n")], OUT, "with a link to the account"),
    "the-link-starts-the-repair": ([(A, "import { change, known as knowns, now, readAccounts }", "import { change, known as knowns, now, readAccounts, start }"), (A, "        return leaves;\n", "        if (!leaves) yield* start({ integration: \"whatsapp\", account: selector }, \"\");\n        return leaves;\n")], GATE, "a link to an account that came"),
    "every-link-opens-the-list": ([(A, "const unknown = Result.isSuccess(read) && absent;", "const unknown = Result.isSuccess(read);")], GATE, "a link to an account that came"),
    "an-unknown-account-keeps-its-page": ([(A, "if (leaves) yield* router.navigate", "if (!leaves) yield* router.navigate")], GATE, "a link to an account this device does not have"),
    "the-empty-page-stays-behind": ([(A, "yield* router.navigate(AppRoute.Accounts.href(), { replace: true });", "yield* router.navigate(AppRoute.Accounts.href(), { replace: false });")], GATE, "a link to an account this device does not have"),
    "a-failed-read-knows-nobody": ([(A, "const unknown = Result.isSuccess(read) && absent;", "const unknown = absent;")], GATE, "a link to an account stays on its page"),
    "a-failed-read-is-not-told": ([(A, "if (Result.isFailure(read) && absent) yield*", "if (false) yield*")], GATE, "a link to an account stays on its page"),
    "the-page-still-calls-it-gone": ([(P, "found: failure !== null && before?.account === null ? null : before }", "found: before }")], GATE, "a link to an account stays on its page"),
    "the-old-list-decides": ([(A, "const read = yield* Effect.result(readAccounts);", "const read = Result.succeed({ accounts: (yield* Effect.map(Stream.runHead(knowns), Option.getOrThrow)).accounts ?? [] });")], GATE, "a link to an account that came"),
}


def read(path):
    return open(path, encoding="utf-8").read()


def write(path, text):
    open(path, "w", encoding="utf-8").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def sh(file, only):
    if file.endswith(".test.ts"):
        return subprocess.run(["bun", "test", "--timeout", "120000", f"./{file}", "-t", only], capture_output=True, text=True)
    return subprocess.run(["bun", "run", "--cwd", "apps/desktop", "e2e", "--workers=2", "--project=chromium", "--retries=0", file, "-g", only], capture_output=True, text=True)


share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
mine = list(faults.items())[share - 1 :: shares]
missed = []
for file, only in sorted({(file, only) for _, (_, file, only) in mine}):
    control = sh(file, only)
    output = control.stdout + control.stderr
    passed = re.findall(r"(\d+) pass", output)
    print("control", file, only, control.returncode, passed, flush=True)
    if control.returncode != 0 or not passed or passed[-1] == "0":
        missed.append(f"control {only}")
        print(output[-4000:], flush=True)
for name, (edits, file, only) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(file, only)
    for path, text in before.items():
        write(path, text)
    output = run.stdout + run.stderr
    failed = re.findall(r"(\d+) fail", output)
    print(f"{name}: exit {run.returncode}, {failed[-1] if failed else 0} red", flush=True)
    if run.returncode == 0 or not failed or failed[-1] == "0":
        missed.append(name)
        print(output[-2500:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
