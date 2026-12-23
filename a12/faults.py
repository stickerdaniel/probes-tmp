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
FENCE = "packages/mirror/fence.ts"
LIFE = "packages/mirror/lifetime.ts"
ROT = "packages/mirror/rotation.ts"
CRED = "packages/mirror/credential.ts"
DAEMON = "apps/engine/src/daemon.ts"
T = "bun test --timeout 60000 ./packages/mirror/lifetime.test.ts ./packages/mirror/credential.test.ts ./apps/engine/src/mirror-start.test.ts"
HELD = 'const before = parts.has(name) ? outcomes.find((outcome) => outcome._tag === "Held" && parts.has(outcome.name)) : undefined;'
NEXT = "selection.some((name) => name === mirrorClass || parts.has(name)) ? freshGeneration() : generation;"

faults = {
    "names-of-main-forgotten": [(ERASE, "...ownedParts.map(partOf), mirror", "mirror")],
    "closed-list-of-classes": [(FENCE, "Schema.Array(Schema.String)", 'Schema.Array(Schema.Literals(["mirror", "store", "wal", "shm", "migrationCopy", "selector", "stagedSelector", "credential"]))')],
    "start-without-the-registered-erasers": [(DAEMON, "removeCredential, classes })", "removeCredential })")],
    "finished-erase-blocks-a-connect": [(LIFE, "        yield* unerased(account);\n", "        if ((yield* Effect.orDie(fence.erasure(account, target))) !== undefined) return yield* new StoreErased({ account, generation: target });\n")],
    "open-erase-lets-connect": [(LIFE, "        yield* unerased(account);\n", "")],
    "open-erase-lets-an-unknown-account-connect": [(LIFE, "return yield* unerased(account);", "return;")],
    "open-erase-of-another-generation-lets-connect": [(LIFE, "        yield* unerased(account);\n", "        if ((yield* Effect.orDie(fence.erasure(account, target)))?.removed === null) return yield* new StoreErased({ account, generation: target });\n")],
    "generation-read-before-the-turn": [
        (ERASE, "  const erase = (account: string, selection: ReadonlyArray<string>) =>\n    handles.exclusive(", "  const erase = (account: string, selection: ReadonlyArray<string>) =>\n    Effect.flatMap(generationOf(account), (generation) => handles.exclusive("),
        (ERASE, "        const generation = yield* generationOf(account);\n", ""),
        (ERASE, "fence.intended(account, generation, selection));\n      }),\n    );", "fence.intended(account, generation, selection));\n      }),\n    ));"),
    ],
    "rotation-beside-an-open-erase": [(ROT, "erasing || !rows.some", "!rows.some")],
    "rotation-behind-an-erase": [(ROT, "erasing || !rows.some((row) => row.account === account && row.generation === source)", "erasing || rows.length + source.length === 0")],
    "first-store-beside-an-open-erase": [(FENCE, "INSERT INTO lifetime (account, generation, epoch, state) VALUES (${account}, ${generation}, 1, 'fenced') ON CONFLICT (account) DO UPDATE SET state = 'fenced'", "UPDATE lifetime SET state = 'fenced' WHERE account = ${account}")],
    "partial-store-forgotten": [(ERASE, "...partialFiles(store), ", "")],
    "second-selection-dropped": [(FENCE, "        const wanted = ", "        if (known !== undefined) return known;\n        const wanted = ")],
    "open-selection-replaced": [(FENCE, "...(known?.removed === null ? known.selection : []), ", "")],
    "generation-kept-after-the-mirror": [(ERASE, NEXT, "generation;")],
    "memory-keeps-the-old-generation": [(ERASE, ", renew(generation, next))", ", Effect.void)")],
    "captures-end-the-generation": [(ERASE, NEXT, "freshGeneration();")],
    "held-class-ends-the-intent": [(ERASE, '      if (outcomes.some(({ _tag }) => _tag === "Held")) return outcomes;\n', "")],
    "first-held-class-ends-the-run": [(ERASE, HELD, 'const before = outcomes.find((outcome) => outcome._tag === "Held");')],
    "key-goes-although-a-file-stays": [(ERASE, HELD, "const before = undefined;")],
    "locked-key-as-a-defect": [(CRED, "Effect.fail(new StoreLocked({ cause: removed.cause }))", "Effect.die(new StoreLocked({ cause: removed.cause }))")],
    "unknown-class-as-done": [(ERASE, '{ name, _tag: "Held", cause: "unknownClass" }', '{ name, _tag: "Erased", removed: 0 }')],
    "journal-file-forgotten": [(ERASE, "`${store}-journal`, ", "")],
    "reclaim-files-forgotten": [(ERASE, ", ...tombstonesIn(path.dirname(store))]", "]")],
    "staged-selector-of-a-reclaim-forgotten": [(ERASE, ".startsWith(stagedSelectorName)", '.startsWith("none")')],
    "other-generations-forgotten": [(ERASE, "...listed(directoryOf(account)).flatMap((entry) => (entry.isDirectory() ? [entry.name] : []))", "")],
    "unknown-files-removed": [(ERASE, 'entry.name.includes(".reclaim-")', "entry.name.length > 0")],
    "folder-not-synced": [(ERASE, 'if (process.platform !== "win32") for (const directory of directories) nodeHost.syncDirectory(directory);', "")],
}

if sys.platform == "win32":
    del faults["folder-not-synced"]
    del faults["key-goes-although-a-file-stays"]
if sys.platform == "darwin":
    del faults["start-without-the-registered-erasers"]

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
