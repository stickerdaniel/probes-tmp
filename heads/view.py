import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
F = "apps/desktop/src/effect/pages/Activity.ts"
R = "apps/desktop/src/effect/activity-reads.ts"
faults = {
    "the-time-moves-the-text": ([(F, '"grid-cols-[68px_16px_minmax(0,1fr)_24px]"', '"grid-cols-[minmax(40px,max-content)_16px_minmax(0,1fr)_24px]"')], "begin at one place"),
    "earlier-entries-join-the-last-group": ([(F, "groupsOf(entries, edges,", "groupsOf(entries, [],")], "groups of their own"),
    "focus-stays-behind": ([(F, "return first === undefined ? settled :", "return first === undefined || true ? settled :")], "groups of their own"),
    "a-later-read-forgets-the-shown-entries": ([(F, "$.evolve({ ...change, reading: true, again: false }).run(ReadActivity.make({ depths: depthsIn(model.known),", "$.evolve({ ...change, reading: true, again: false }).run(ReadActivity.make({ depths: {},")], "keeps every entry that is shown"),
    "a-failed-page-is-silent": ([(F, "known.stuck ? failureLine(h, activityCopy.unreadEarlier) : null,", "null,")], "do not load say so"),
    "an-unlock-reads-nothing": ([(F, "statesOf(stores) === statesOf(model.stores) ? $.evolve({ stores })", "statesOf(stores) !== null ? $.evolve({ stores })")], "a locked keyring leaves"),
    "a-locked-keyring-is-a-failure": ([(F, ".filter(({ closed }) => !closed || allOpen(stores))", "")], "a locked keyring leaves"),
    "a-refused-store-is-silent": ([(F, "!closed || allOpen(stores)", "!closed")], "the others stay (StoreRefused)"),
    "no-notice-for-closed-stores": ([(F, "      notice,\n      ...lines", "      ...lines")], "a locked keyring leaves"),
    "a-gone-assistant-shows-its-id": ([(R, "? gone : name", "? id : name")], "the name and the logo of its program"),
    "a-capital-inside-a-sentence": ([(R, "assistantOr(activityCopy.goneAssistant.inSentence)", "headingOf")], "a small letter inside a sentence"),
    "one-logo-for-every-assistant": ([(F, "ProgramLogo(h, assistant,", 'ProgramLogo(h, { id: "other" },')], "the name and the logo of its program"),
    "a-failed-part-is-silent": ([(F, "      ...lines.map((text) => failureLine(h, text)),\n", "")], "one part that does not load"),
    "midnight-changes-nothing": ([(F, "read({ ...change, now: at, failure: null })", "read({ ...change, failure: null })"), (F, "$.evolve({ known: kept, now: at,", "$.evolve({ known: kept,")], "at midnight"),
    "a-new-journal-looks-empty": ([(F, "known.unread.length === 0 && since === null", "known.unread.length === 0")], "started anew says"),
    "a-gone-account-shows-its-id": ([(F, "(accounts[account]?.label ?? activityCopy.goneAccount)", "(accounts[account]?.label ?? account)")], "stand on a second line"),
    "one-account-has-a-second-line": ([(F, "held.integration === integration).length > 1", "held.integration === integration).length > 0")], "stand in one order"),
    "a-list-is-wider-than-a-phone": ([(F, '.class("bg-background divide-y overflow-hidden rounded-[10px] border")', '.class("bg-background divide-y overflow-hidden rounded-[10px] border min-w-[480px]")')], "outside a window of 390"),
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
    return subprocess.run(["bun", "run", "--cwd", "apps/desktop", "e2e", "--workers=2", "--project=chromium", "--retries=0", "activity.e2e.ts", "-g", only], capture_output=True, text=True, encoding="utf-8", errors="replace")


mine = list(faults.items())[share - 1 :: shares]
control = sh("|".join(re.escape(only) for _, (_, only) in mine))
output = control.stdout + control.stderr
print("control", control.returncode, re.findall(r"\d+ (?:passed|failed)", output), flush=True)
missed = [] if control.returncode == 0 else ["control"]
if missed:
    print(output[-4000:], flush=True)
for name, (edits, only) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(re.escape(only))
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
