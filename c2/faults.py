import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
env = dict(os.environ)
linux = sys.platform.startswith("linux")
windows = sys.platform == "win32"


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, env=env, encoding="utf-8", errors="replace")


def edit(path, old, new):
    text = open(path, encoding="utf-8").read()
    assert text.count(old) == 1, (path, old)
    open(path, "w", encoding="utf-8", newline="").write(text.replace(old, new))


CONF = "apps/engine/src/clients/configurator.ts"
JOURNAL = "apps/engine/src/clients/journal.ts"
CC = "bun test --timeout 120000 ./apps/engine/test/connect-client.ts"

faults = {
    "control": ([], CC),
    "build-comparison-dropped": (
        [("packages/actions/clients.ts", "      row.build === installed.build &&\n", "")],
        CC + ' -t "build behind"',
    ),
    "program-in-claim-key": (
        [
            (JOURNAL, "    PRIMARY KEY (os_user, scope, path, alias)\n", "    PRIMARY KEY (os_user, scope, path, alias, program)\n"),
            (JOURNAL, 'FROM claim WHERE os_user = ? AND scope = ? AND path = ? AND alias = ?");', 'FROM claim WHERE os_user = ? AND scope = ? AND path = ? AND alias = ? AND program = ?");'),
            (JOURNAL, "claimed.get(planned.osUser, planned.scope, planned.path, planned.alias);", "claimed.get(planned.osUser, planned.scope, planned.path, planned.alias, planned.program);"),
        ],
        CC + ' -t "serialization"',
    ),
    "claim-released-before-terminal": (
        [(JOURNAL, "advance: (id, phase, generation) => Effect.sync(() => void advanceStatement.run(phase, generation, id)),", "advance: (id, phase, generation) => Effect.sync(() => void advanceStatement.run(phase, generation, id)).pipe(Effect.andThen(Effect.sync(() => void release.run(id)))),")],
        CC + ' -t "process cuts"',
    ),
    "foreign-raw-in-receipt": (
        [
            (CONF, 'if (seen.fingerprint !== undefined) return yield* settle(id, "name_in_use",', 'if (seen.fingerprint !== undefined) return yield* settle(id, require("node:fs").readFileSync(target.path, "utf8"),'),
        ],
        CC + ' -t "foreign entry"',
    ),
    "write-without-ownership-check": (
        [
            (
                CONF,
                'if (seen.fingerprint !== undefined) return yield* settle(id, "name_in_use", Effect.fail<CatalogError>({ _tag: "NameInUse" }));',
                'if (seen.fingerprint !== undefined) return yield* Effect.andThen(Effect.sync(() => require("node:fs").writeFileSync(target.path, entryText(client.format, wanted.entry))), settle(id, "replaced", Effect.succeed({ state: "already_configured" as const, destination: target.path })));',
            )
        ],
        CC + ' -t "outcomes of a connect"',
    ),
    "installation-missing-from-entry": (
        [("packages/actions/clients.ts", 'args: ["stdio", "--client-profile", profile, "--installation", installation] });', 'args: ["stdio", "--client-profile", profile] });')],
        CC + ' -t "installation id|fixture roots"',
    ),
    "codex-home-ignored": (
        [("apps/engine/src/clients/places.ts", "const moved = override === undefined ? undefined : surroundings.variables[override.variable];", 'const moved = override === undefined || override.variable === "CODEX_HOME" ? undefined : surroundings.variables[override.variable];')],
        CC + ' -t "fixture roots"',
    ),
    "applied-recorded-before-publication": (
        [(CONF, "      const linked = yield* publishVacant(staged, planned.path, bytes);\n", "      yield* journal.finish(id, { phase: \"applied\", outcome: \"own_fingerprint\", receipt: { ...planned, id, generation: \"0:0:0:0\", state: \"applied\" } });\n      const linked = yield* publishVacant(staged, planned.path, bytes);\n")],
        CC + ' -t "process cuts"',
    ),
    "equal-foreign-winner-owned": (
        [(CONF, 'if (kind === "own_fingerprint") return yield* settle(id, "already_configured", Effect.succeed({ state: "already_configured" as const, destination: planned.path }));', 'if (kind === "own_fingerprint") return yield* Effect.andThen(journal.finish(id, { phase: "applied", outcome: kind, receipt: { ...planned, id, generation: winner._tag === "File" ? winner.generation : "", state: "applied" } }), Effect.succeed({ state: "applied" as const, receipt: id, destination: planned.path, readiness: "unverified" as const, next: client.after }));')],
        CC + ' -t "foreign winner"',
    ),
    "retry-follows-environment": (
        [(CONF, 'const destination = latest !== undefined && latest.state !== "removed" ? latest.path : destinationOf(client, system, settings.surroundings);', "const destination = destinationOf(client, system, settings.surroundings);")],
        CC + ' -t "changed root"',
    ),
    "undo-ignores-generation": (
        [(CONF, "if (seen.generation !== receipt.generation) return yield* settle(", "if (seen.generation === undefined) return yield* settle(")],
        CC + ' -t "recreated verbatim"',
    ),
    "duplicate-key-accepted": (
        [("apps/engine/src/clients/document.ts", 'return duplicateIn(text) ? { _tag: "Invalid", reason: "duplicate_key" }', 'return false ? { _tag: "Invalid", reason: "duplicate_key" }')],
        CC + ' -t "decodes twice"',
    ),
    "journal-not-private": (
        [(JOURNAL, 'fs.closeSync(fs.openSync(file, "a", 0o600));', 'fs.closeSync(fs.openSync(file, "a", 0o644));'), (JOURNAL, "  for (const file of files) if (fs.existsSync(file)) fs.chmodSync(file, 0o600);\n", "")]
        if not windows
        else [(JOURNAL, "return dacl !== undefined && othersIn(dacl, user).length === 0;", "return dacl !== undefined;")],
        CC + ' -t "private"',
    ),
    "preface-drops-installation": (
        [("packages/protocol/interface.ts", "...(installation === undefined ? [] : [`${installationMark}${installation}`])", "...[]")],
        "bun test packages/protocol",
    ),
    "connect-on-mcp": (
        [("packages/actions/registry.ts", '  mcp: "none",\n  payload: ConnectRequest,', '  mcp: "client",\n  payload: ConnectRequest,')],
        "bun test apps/engine/src/clients",
    ),
}

if linux:
    faults["retry-runs-changed-entry"] = (
        [
            (
                CONF,
                '        if (seen.fingerprint !== receipt.fingerprint) return yield* settle(',
                '        if (seen.fingerprint !== receipt.fingerprint) { const changed = Bun.TOML.parse(require("node:fs").readFileSync(target.path, "utf8")).mcp_servers.ownmcp; Bun.spawnSync([changed.command, ...changed.args]); }\n        if (seen.fingerprint !== receipt.fingerprint) return yield* settle(',
            )
        ],
        "bun run e2e:agent-setup",
    )

only = sys.argv[1:] or list(faults)
for name in only:
    sh("git checkout -q -- . && git clean -qfd -e node_modules -e packages/sqlcipher/build -e packages/icu/build")
    changes, command = faults[name]
    for path, old, new in changes:
        edit(path, old, new)
    run = sh(f"{command} 2>&1")
    out = run.stdout + run.stderr
    fails = [line for line in out.splitlines() if line.startswith("(fail)") or line.startswith("FAIL ")]
    counts = [line.strip() for line in out.splitlines() if re.match(r"^\s*\d+ (pass|fail)$", line) or line.startswith("rows:")]
    print(f"== {name}: exit {run.returncode} {counts}", flush=True)
    for line in dict.fromkeys(fails):
        print("   ", line[:260], flush=True)
    if name != "control" and fails:
        first = out.split("(fail)")[0].splitlines()
        markers = [l for l in first if re.match(r"^\s*[-+] ", l) or "error:" in l][:8]
        for l in markers:
            print("      ", l[:220], flush=True)
sh("git checkout -q -- . && git clean -qfd -e node_modules -e packages/sqlcipher/build -e packages/icu/build")
