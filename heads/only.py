import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
F = "apps/desktop/src/effect/pages/Activity.ts"
R = "apps/desktop/src/effect/activity-reads.ts"
A = "apps/desktop/src/effect/App.ts"
faults = {
    "the-menu-opens-a-dialog": ([(A, 'if (offer !== "activity") return $.evolve({ entry: offer, removal: "dialog" });', 'if (offer !== null) return $.evolve({ entry: "remove" as const, removal: "dialog" });')], "the menu of an account opens"),
    "every-entry-opens-the-page": ([(A, 'if (offer !== "activity") return $.evolve({ entry: offer, removal: "dialog" });', '')], "removal.e2e.ts from the page of the account the dialog names the account"),
    "the-menu-opens-every-account": ([(A, "AppRoute.AccountActivity({ params: { account: $.model.route.params.selector } })", "AppRoute.Activity()")], "the menu of an account opens"),
    "the-page-has-no-section": ([(A, 'route._tag === "AccountActivity" ? "Activity" : ', "")], "the menu of an account opens"),
    "writes-of-every-account": ([(R, "...(only === null ? {} : { account: only }),", "")], "the menu of an account opens"),
    "device-actions-of-every-account": ([(R, "attempts.filter((attempt) => only === null || accountIn(attempt) === only)", "attempts")], "the menu of an account opens"),
    "actions-without-an-account": ([(R, "accountIn(attempt) === only)", "(accountIn(attempt) ?? only) === only)")], "the menu of an account opens"),
    "changes-of-every-account": ([(R, "known.filter(({ selector }) => only === null || selector === only)", "known")], "the menu of an account opens"),
    "the-account-stands-twice": ([(F, "account === null && severalOf(known, row)", "severalOf(known, row)")], "the menu of an account opens"),
    "the-cross-leads-nowhere": ([(F, "href: AppRoute.Activity.href(),", "href: AppRoute.AccountActivity.href({ params: { account } }),")], "the cross brings"),
    "a-restore-reads-every-account": ([(F, "further, only: $.props.account }", "further, only: model.restoring === null ? $.props.account : null }")], "a restore on the page of one account"),
    "a-second-read-has-every-account": ([(F, "further: null, only: $.props.account }", "further: null, only: null }")], "a restore during a read of one account"),
    "a-gone-account-is-silent": ([(F, 'children(kept ? activityCopy.goneKept : activityCopy.goneText) : null,', 'children("") : null,')], "an account that is gone says so"),
    "a-gone-account-is-a-failure": ([(R, "(error) => only !== null && missingAccount(error)", "() => false")], "an account that is gone says so"),
    "a-gone-account-has-its-identifier": ([(F, "(gone ? activityCopy.removedAccount :", "(gone ? account :")], "an account that is gone says so"),
    "a-gone-account-has-an-empty-page": ([(F, " && (account === null || known.accounts[account] !== undefined)", "")], "an account that is gone says so"),
    "accounts-that-do-not-load-are-gone": ([(F, "held === undefined && known.unread.length === 0;", "held === undefined;")], "an account is not called gone"),
}


def read(path):
    return open(path, encoding="utf-8").read()


def write(path, text):
    open(path, "w", encoding="utf-8").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def sh(only):
    return subprocess.run(["bun", "run", "--cwd", "apps/desktop", "e2e", "--workers=2", "--project=chromium", "--retries=0", *(only.split(" ", 1)[:1] if ".e2e.ts " in only else ["activity.e2e.ts"]), "-g", only.split(" ", 1)[1] if ".e2e.ts " in only else only], capture_output=True, text=True, encoding="utf-8", errors="replace")


mine = list(faults.items())[share - 1 :: shares]
control = sh("|".join(re.escape(only) for _, (_, only) in mine if ".e2e.ts " not in only))
output = control.stdout + control.stderr
print("control", control.returncode, re.findall(r"\d+ (?:passed|failed)", output), flush=True)
missed = [] if control.returncode == 0 else ["control"]
if missed:
    print(output[-4000:], flush=True)
for name, (edits, only) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(only)
    for path, text in before.items():
        write(path, text)
    output = run.stdout + run.stderr
    failed = re.findall(r"(\d+) failed", output)
    print(f"{name}: exit {run.returncode}, {failed[0] if failed else 0} red", flush=True)
    if run.returncode == 0 or not failed:
        missed.append(name)
        print(output[-2500:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
