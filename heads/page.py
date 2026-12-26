import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
O = "apps/desktop/src/effect/activity.ts"
C = "apps/desktop/src/effect/activity-copy.ts"
T = "bun test ./apps/desktop/src/effect/activity.test.ts ./apps/desktop/src/effect/activity-copy.test.ts"

faults = {
    "all-loaded-entries-show": [(O, "line === null || !isBelow(place, line)", "line === null || line !== null")],
    "the-oldest-end-holds": [(O, "const [line = null] = ends.toSorted(compared);", "const line = ends.toSorted(compared).at(-1) ?? null;")],
    "a-finished-source-holds": [(O, "(more ? entries.slice(-1)", "(more || !more ? entries.slice(-1)")],
    "time-alone-orders": [(O, "time = Math.min(time, entry.at);", "time = entry.at;")],
    "equal-times-mix": [(O, "  if (one.source !== other.source) return one.source < other.source ? -1 : 1;\n", "")],
    "earlier-entries-join-a-shown-group": [(O, "edges.filter((edge) => isBelow(place, edge)).length", "edges.filter((edge) => isBelow(place, edge) && isBelow(edge, place)).length")],
    "an-edge-counts-rows": [(O, "{ ...last.place, index: Number.MAX_SAFE_INTEGER }", "{ ...last.place, index: last.place.index }")],
    "one-group-per-caller": [(O, "JSON.stringify([entry.caller, day])", "JSON.stringify([entry.caller])")],
    "yesterday-starts-after-24-hours": [(O, "const behind = dayNumber(today) - dayNumber(then);", "const behind = Math.floor((now - at) / dayLength);")],
    "the-clock-has-24-hours": [(O, "...(hourCycle === undefined ? {} : { hourCycle })", "hourCycle: \"h23\"")],
    "the-digits-are-latin": [(O, "minute: \"2-digit\", numberingSystem,", "minute: \"2-digit\", numberingSystem: \"latn\",")],
    "a-start-in-a-closed-window-reads-done": [(C, ' || endedUnstarted(attempt)', '')],
    "a-start-in-a-closed-window-is-a-cancel": [(C, 'if ("attempt" in target) return', 'if ("attempt" in target || (outcome.kind === "returned" && outcome.state === "cancelled")) return')],
    "a-cancelled-sign-in-did-not-finish": [(C, '!("attempt" in attempt.target) && ', '')],
    "a-date-has-latin-digits": [(O, 'undefined : "numeric", numberingSystem })', 'undefined : "numeric", numberingSystem: "latn" })')],
    "an-undo-by-hand-is-unclear": [(C, 'action === "client connect" && "state" in outcome', '"state" in outcome')],
    "an-undo-by-hand-shows-how": [(C, 'return deed("Disconnected", "disconnect", names.program(attempt.target));', 'return byHand(attempt) ? deed("Showed", "show", "how") : deed("Disconnected", "disconnect", names.program(attempt.target));')],
    "new-settings-are-a-new-record": [(C, 'settings: "with new limits and active times"', 'settings: "a new record of sent messages and used limits"')],
    "an-unsent-write-was-used": [(C, "not_sent: \"Tried\"", "not_sent: \"Used\"")],
    "a-rejected-write-was-paused": [(C, "rejected: activityCopy.notDone", "rejected: \"Paused\"")],
    "a-lost-end-reads-done": [(C, "if (outcome.kind === \"unknown\" || ", "if (")],
    "a-held-deletion-reads-done": [(C, "(\"held\" in outcome && outcome.held.length > 0) || ", "")],
    "a-restore-names-both-values": [(C, "return change.action === \"restore\" ? `${verb} ${limit} to ${after}`", "return change.action === \"off\" ? `${verb} ${limit} to ${after}`")],
}


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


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
