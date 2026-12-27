import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
F = "apps/desktop/src/effect/pages/Activity.ts"
S = "apps/desktop/src/effect/account-state.ts"
C = "apps/desktop/src/effect/connect-copy.ts"
T = "stands above the entries, leads to its page"
faults = {
    "a-check-needs-nobody": ([(S, 'state === "signedOut" || state === "checkpoint";', 'state === "signedOut";')], T),
    "a-sign-out-needs-nobody": ([(S, 'state === "signedOut" || state === "checkpoint";', 'state === "checkpoint";')], T),
    "a-pause-needs-a-person": ([(S, 'state === "signedOut" || state === "checkpoint";', 'state === "signedOut" || state === "checkpoint" || state === "paused";')], "each account in need"),
    "a-check-reads-as-a-sign-out": ([(C, "title: connectCopy.checkTitle(site), text", "title: connectCopy.signedOutTitle(site), text")], T),
    "the-entry-opens-the-list": ([(F, "AppRoute.Account.href({ params: { selector: account } })", "AppRoute.Accounts.href()")], T),
    "the-entry-stands-below": ([(F, "      urgent.length === 0 ? null : needed(h, urgent, account),\n", ""), (F, "      known.stuck ? failureLine", "      urgent.length === 0 ? null : needed(h, urgent, account),\n      known.stuck ? failureLine")], T),
    "the-entry-stays": ([(F, "Listed: ({ needs }) => $.evolve({ needs }),", "Listed: ({ needs }) => (needs.length === 0 ? $ : $.evolve({ needs })),")], T),
    "one-account-shows-every-need": ([(F, "needs.filter((need) => account === null || need.account === account)", "needs")], "each account in need"),
    "one-entry-for-all": ([(F, "urgent.length === 0 ? null : needed(h, urgent, account)", "urgent.length === 0 ? null : needed(h, urgent.slice(0, 1), account)")], "each account in need"),
    "one-account-stands-twice": ([(F, "only === null && several ?", "several ?")], "each account in need"),
    "two-accounts-look-alike": ([(F, "only === null && several ?", "only !== null && several ?")], "each account in need"),
    "accounts-that-do-not-load-are-signed-out": ([(F, "if (accounts === null || unread !== null) return [];", "if (accounts === null) return [];")], "no account is called signed out"),
    "the-button-leaves-a-narrow-window": ([(F, "gap-3 max-md:min-h-5 max-md:flex-col max-md:items-start max-md:gap-1\").children(\n          h.div.class(\"min-w-0\").children(\n            h.p.class(\"text-sm leading-5 text-pretty wrap-break-word\").children(title)", "gap-3\").children(\n          h.div.class(\"min-w-80 shrink-0\").children(\n            h.p.class(\"text-sm leading-5 text-pretty wrap-break-word\").children(title)")], "a long page has no part outside"),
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
