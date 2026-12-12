import subprocess, sys, os, re

os.chdir(os.environ.get("REPO", os.path.expanduser("~/repo")))
env = dict(os.environ)

def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, env=env)

def edit(path, old, new):
    text = open(path).read()
    assert text.count(old) == 1, (path, old)
    open(path, "w").write(text.replace(old, new))

DETECT = "apps/engine/src/clients/detect.ts"
faults = {
    "control": [],
    "config-dir-installed": [(DETECT,
        "        for (const signal of client.systems[on].signals) {",
        "        const settings = destinationOf(client, on, surroundings);\n        if (settings !== undefined && Option.isSome(yield* Effect.option(fs.stat(path.dirname(settings))))) return { client: client.id, status: \"found\", signal: \"executable\" } as const;\n        for (const signal of client.systems[on].signals) {"),
        (DETECT, 'import { joinIn, resolve, type Surroundings, surroundingsOf } from "./places.ts";', 'import path from "node:path";\nimport { destinationOf, joinIn, resolve, type Surroundings, surroundingsOf } from "./places.ts";')],
    "detect-on-mcp": [("packages/actions/registry.ts",
        '  effect: "read",\n  mcp: "none",\n  payload: Schema.Struct({}),\n  success: Schema.Struct({ clients: Schema.Array(Detected) }),',
        '  effect: "read",\n  mcp: "client",\n  payload: Schema.Struct({}),\n  success: Schema.Struct({ clients: Schema.Array(Detected) }),')],
    "detect-for-profile": [("apps/engine/src/actions.ts",
        '      if (principal._tag !== "Owner") return yield* Effect.fail(grantDenied);\n      return yield* installedClients;',
        '      return principal._tag === "Owner" || principal._tag === "Profile" ? yield* installedClients : yield* Effect.fail(grantDenied);')],
    "detect-reads-file": [(DETECT,
        "            if (Option.isSome(info) && holds(on, signal.kind, info.value)) return",
        "            if (Option.isSome(info) && info.value.type === \"File\") yield* Effect.option(fs.readFile(place));\n            if (Option.isSome(info) && holds(on, signal.kind, info.value)) return")],
    "unqualified-signal-used": [(DETECT,
        "detect(localClients.map((client) => qualifiedOnly(client)), on, surroundings)",
        "detect(localClients.map((client) => client), on, surroundings)")],
    "evidence-ignored": [("packages/actions/clients-document.ts",
        "  const rows = evidence.rows.filter((row) => row.client === client.id);",
        "  const rows: ReadonlyArray<EvidenceRow> = [];")],
    "class-ignored": [("packages/actions/clients.ts",
        '  const revisions = rows.filter((row) => row.class === "observed").map(reachedRevision);',
        '  const revisions = rows.map(reachedRevision);')],
    "docs-drift": [("packages/actions/clients.ts", 'after: "Restart Grok Build.",', 'after: "Restart Grok Build now.",')],
    "logo-style": [("packages/actions/logos/grok.svg", '<path d=', '<style>path{fill:red}</style><path d=')],
    "codex-home-ignored": [("packages/actions/clients.ts",
        '      linux: { signals: [{ kind: "loginPath", name: "codex" }], destination: { at: ["home", ".codex", "config.toml"], override: { variable: "CODEX_HOME", file: "config.toml" } } },',
        '      linux: { signals: [{ kind: "loginPath", name: "codex" }], destination: { at: ["home", ".codex", "config.toml"] } },')],
}

tests = "packages/actions/clients.test.ts apps/engine/src/clients api/actions.test.ts apps/engine/src/faces.test.ts"
only = sys.argv[1:] or list(faults)
for name in only:
    sh("git checkout -q -- . && git clean -qfd")
    for path, old, new in faults[name]:
        edit(path, old, new)
    run = sh(f"bun test --timeout 60000 {tests} 2>&1")
    out = run.stdout + run.stderr
    fails = [line for line in out.splitlines() if line.startswith("(fail)")]
    counts = [line.strip() for line in out.splitlines() if re.match(r"^\s*\d+ (pass|fail)$", line)]
    print(f"== {name}: exit {run.returncode} {counts}")
    for line in fails:
        print("   ", line)
    if name != "control" and fails:
        first = out.split("(fail)")[0].splitlines()
        diff = [l for l in first if l.strip().startswith(("-", "+")) and not l.strip().startswith(("---", "+++"))][:6]
        for l in diff:
            print("      ", l[:200])
sh("git checkout -q -- . && git clean -qfd")
