import subprocess, sys
M, C, L = "packages/mirror/mirror.ts", "packages/mirror/changelog.ts", "packages/mirror/lifetime.ts"
P, G = "apps/engine/src/profiles.ts", "apps/engine/src/gate.ts"
log = "./packages/mirror/changelog.test.ts"
lif = "./packages/mirror/lifetime.test.ts"
sets = {
    "log": {
        "T1 the writer is the reader": (L, "return { sql, read, mirror } satisfies Lifetime;", "return { sql, read: sql, mirror } satisfies Lifetime;", lif),
        "T2 the digest is not saved": (M, "attribution = ${encodeAttribution(observation.attribution)}, digest = ${digest}, seq = ${seq}", "attribution = ${encodeAttribution(observation.attribution)}, seq = ${seq}", log),
        "T3 a lost digest takes no number": (M, "known.digest !== digest);", "(observation.digest !== undefined && known.digest !== digest));", log),
        "T4 a log at 0 starts again": (C, "WHERE generation IS NULL", "WHERE generation IS NULL OR sequence = 0", lif),
    },
    "gate": {
        "F1 save and note are two steps": (P, "return Effect.uninterruptible(Effect.tap(open(id, program), () => Effect.sync(() => void (done = true))));", "return Effect.tap(open(id, program), () => Effect.sync(() => void (done = true)));", "./apps/engine/src/client-connect.test.ts"),
    },
}
missed = 0
for name, (file, old, new, test) in sets[sys.argv[1]].items():
    source = open(file).read()
    if source.count(old) != 1:
        print(f"FAULT {name}: the text stands {source.count(old)} times", flush=True); missed += 1; continue
    open(file, "w").write(source.replace(old, new))
    done = subprocess.run(["timeout", "600", "bun", "run", "test", test], capture_output=True, text=True)
    open(file, "w").write(source)
    text = done.stdout + done.stderr
    print(f"FAULT {name}: exit {done.returncode}", flush=True)
    lines = text.splitlines()
    for at, line in enumerate(lines):
        if "(fail)" in line or line.strip().startswith(("+ ", "- ", "+  ", "-  ")) or " fail" in line: print("   ", line[:260], flush=True)
    missed += done.returncode == 0
sys.exit(1 if missed else 0)
