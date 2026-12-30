"""Plants one fault at a time and expects a red test.

python3 wiring-faults.py <repository root> [--check] [part of a name ...]

--check compares the old texts with the files and runs nothing.
The files change in place, so give it a checkout of its own.
"""
import os
import subprocess
import sys

WIRING = "apps/engine/src/bridge/connections.ts"
ENGINE = "apps/engine/src/engine.ts"
TEST = "apps/engine/src/bridge/connections.test.ts"

FAULTS = [
    ("the registry layer gets no bridges", WIRING, "Layer.provide(enrolment, Layer.succeed(Bridges)(stops))", "enrolment", TEST),
    ("the pool ignores a withdrawal", WIRING, "isStopped: stops.isStopped, ", "", TEST),
    ("renew stays in the browser", WIRING, "renew: (accounts, change, within) => Effect.uninterruptible(sideBySide(browser.renew(accounts, change, within), pool.renew(accounts, undefined, within))),", "renew: browser.renew,", TEST),
    ("retire stays in the browser", WIRING, "retire: (account) => sideBySide(browser.retire(account), pool.retire(account)),", "retire: browser.retire,", TEST),
    ("rest stays in the browser", WIRING, "rest: (account) => sideBySide(browser.rest(account), pool.rest(account)),", "rest: browser.rest,", TEST),
    ("forget always asks the browser", WIRING, "(isBridge ? Effect.tap(pool.forget(account), () => Effect.sync(() => forgetSession(account))) : browser.forget(account))", "(isBridge ? browser.forget(account) : browser.forget(account))", TEST),
    ("forget always asks the pool", WIRING, ": browser.forget(account))", ": pool.forget(account))", TEST),
    ("forget keeps the session", WIRING, "void sessions.delete(account)", "undefined", TEST),
    ("each start opens a new session", WIRING, "        sessions.set(account, keeper);\n", "", TEST),
    ("accounts share a private folder", WIRING, "nameOf(folder))", 'nameOf("one"))', TEST),
    ("a sign-in is unknown", WIRING, " ?? (yield* candidates.current).find(isIt)", "", TEST),
    ("the browser and the workers end in turn", WIRING, 'Scope.fork(scope, "parallel")', 'Scope.fork(scope, "sequential")', TEST),
    ("the workers outlive the engine", WIRING, '        yield* Scope.fork(ends, "sequential"),\n      );', "        yield* Scope.make(),\n      );", TEST),
    ("a folder replaces a bridge of the release", WIRING, "locked.has(bridge) ? undefined : folderBridges.get(bridge)", "folderBridges.get(bridge)", TEST),
    ("folder bridges always run", WIRING, "isStopped: stops.isStopped, isDevelopment })", "isStopped: stops.isStopped, isDevelopment: true })", TEST),
    ("folder bridges never run", WIRING, "isStopped: stops.isStopped, isDevelopment })", "isStopped: stops.isStopped, isDevelopment: false })", TEST),
    ("a folder bridge is unknown without the switch", WIRING, ": folderBridges.get(bridge);", ": isDevelopment ? folderBridges.get(bridge) : undefined;", TEST),
    ("busy is lost", WIRING, "busy, health });", "busy: () => undefined, health });", TEST),
    ("health is lost", WIRING, "busy, health });", "busy, health: () => Effect.succeed(undefined) });", TEST),
    ("the switch is ignored", ENGINE, "Effect.provideService(Development, dev)", "Effect.provideService(Development, false)", TEST),
    ("the switch is always on", ENGINE, "Effect.provideService(Development, dev)", "Effect.provideService(Development, true)", TEST),
    ("each route gets the writes", "apps/engine/src/bridge/worker.ts", "writableOn(binding.route, capabilities, connection)", "connection", TEST),
    ("any route with writes counts", "apps/engine/src/bridge/worker.ts", 'held.route === route && held.capability', "held.capability", TEST),
]

RUN = {
    "each route gets the writes": "sends on the route that its file declares",
    "any route with writes counts": "sends on the route that its file declares",
    "the registry layer gets no bridges": "ends the worker of its bridge",
    "the pool ignores a withdrawal": "ends the worker of its bridge",
    "renew stays in the browser": "ends the worker of its bridge",
    "retire stays in the browser": "loses its worker by a disconnect",
    "rest stays in the browser": "loses its worker by a pause",
    "forget always asks the browser": "loses its private folder",
    "forget always asks the pool": "loses its private folder",
    "forget keeps the session": "loses its private folder",
    "each start opens a new session": "loses its worker by a pause",
    "accounts share a private folder": "leaves no worker of two accounts",
    "a sign-in is unknown": "runs during its sign-in",
    "the browser and the workers end in turn": "leaves no worker of two accounts",
    "the workers outlive the engine": "leaves no worker of two accounts",
    "a folder replaces a bridge of the release": "never replaces a bridge",
    "folder bridges always run": "is incompatible in every other engine",
    "folder bridges never run": "never replaces a bridge",
    "a folder bridge is unknown without the switch": "is incompatible in every other engine",
    "busy is lost": "is busy while its queue is full",
    "health is lost": "reads and writes in one worker",
    "the switch is ignored": "depends on the command line alone",
    "the switch is always on": "depends on the command line alone",
}


def tested(root, test, name):
    folder = "apps/engine"
    command = ["bun", "test", "--timeout", "90000", os.path.relpath(test, folder), "-t", name]
    try:
        run = subprocess.run(command, cwd=os.path.join(root, folder), capture_output=True, text=True, timeout=300, env={**os.environ, "CLAUDECODE": ""})
    except subprocess.TimeoutExpired:
        return "TIMEOUT", ""
    text = run.stdout + run.stderr
    if run.returncode == 0:
        return "GREEN", text
    if "timed out after" in text:
        return "TIMEOUT", text
    return ("red" if "(fail)" in text else "ERROR"), text


def main():
    root = os.path.abspath(sys.argv[1])
    rest = sys.argv[2:]
    only_check = "--check" in rest
    parts = [part for part in rest if part != "--check"]
    faults = FAULTS[int(sys.argv[2])::int(sys.argv[3])]
    bad = 0
    for name, file, old, _, _ in faults:
        count = open(os.path.join(root, file)).read().count(old)
        if count != 1:
            bad += 1
            print(f"NO SINGLE MATCH ({count}) {name}")
    if only_check or bad:
        print(f"{len(faults)} faults, {bad} without a single match")
        return bad > 0
    for test, name in sorted({(fault[4], RUN[fault[0]]) for fault in faults}):
        outcome, text = tested(root, test, name)
        print(f"{'green' if outcome == 'GREEN' else 'BASE ' + outcome} unchanged: {name}", flush=True)
        if outcome != "GREEN":
            bad += 1
            print(text[-3000:])
    if bad:
        return True
    for name, file, old, new, test in faults:
        path = os.path.join(root, file)
        source = open(path).read()
        try:
            open(path, "w").write(source.replace(old, new, 1))
            outcome, text = tested(root, test, RUN[name])
        finally:
            open(path, "w").write(source)
        bad += outcome != "red"
        print(f"{outcome} {name}", flush=True)
        if outcome != "red":
            print(text[-3000:])
    print(f"{len(faults)} faults, {len(faults) - bad} red")
    return bad > 0


sys.exit(main())
