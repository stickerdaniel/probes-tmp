import json, os, subprocess, sys
missed = 0; part, parts, tests = int(os.environ["PART"]), 2, ['scripts/mac-requests.test.ts', 'scripts/required.test.ts', 'scripts/acquisition.test.ts', 'scripts/tested-trees.test.ts', 'scripts/macos-jobs.test.ts', 'scripts/main-packages.test.ts', 'scripts/member-jobs.test.ts']
clean = subprocess.run(["bun", "test", *tests], capture_output=True, text=True)
if clean.returncode: sys.exit("red without a fault: " + "; ".join(l for l in clean.stderr.splitlines() if l.startswith("(fail)")))
for name, path, a, b in json.load(open(sys.argv[1]))[part::parts]:
    before = open(path).read(); assert before.count(a) >= 1, (name, before.count(a))
    open(path, "w").write(before.replace(a, b))
    r = subprocess.run(["bun", "test", *tests], capture_output=True, text=True)
    red = sorted({l for l in r.stderr.splitlines() if l.startswith("(fail)")}); missed += r.returncode == 0
    print("found" if r.returncode else "MISSED", "|", name, "|", len(red), "red:", red[:2], flush=True); open(path, "w").write(before)
sys.exit(missed)
