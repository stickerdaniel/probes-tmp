import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
J = "packages/core/journal.ts"
journal = "./packages/core/journal.test.ts"
only = "reads the indexes of open calls alone"

faults = {
    "the-start-searches-every-sent-call": ([(J, "FROM claim INDEXED BY claim_running WHERE state = 'dispatched'", "FROM claim NOT INDEXED WHERE state = 'dispatched'")], journal, only),
    "the-start-searches-every-waiting-call": ([(J, "FROM claim INDEXED BY claim_waiting WHERE state", "FROM claim NOT INDEXED WHERE state")], journal, only),
    "sqlite-chooses-the-index-of-a-saved-read": ([(J, "SELECT claim.id FROM claim INDEXED BY claim_running JOIN", "SELECT claim.id FROM claim INDEXED BY claim_identity JOIN")], journal, only),
    "a-list-searches-once-for-each-row": ([(J, "SELECT 1 FROM claim INDEXED BY claim_running JOIN", "SELECT 1 FROM claim INDEXED BY claim_identity JOIN")], journal, only),
    "a-query-asks-for-more-than-its-index-has": ([(J, "AND claim.state = 'dispatched' AND claim.outcome IS NULL LIMIT 1", "AND claim.state = 'dispatched' LIMIT 1")], journal, only),
    "the-migration-lacks-an-index": ([(J, "    yield* sql`CREATE INDEX claim_waiting ON claim (created_at) WHERE state = 'claimed'`;\n", "")], journal, only),
}

def sh(only, files):
    return subprocess.run(["bun", "test", "--timeout", "60000", "-t", only, *files], capture_output=True, text=True, encoding="utf-8", errors="replace", shell=False)


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


mine = list(faults.values())[share - 1 :: shares]
control = sh("|".join(sorted({only for _, _, only in mine})), sorted({file for _, file, _ in mine}))
print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
missed = [] if control.returncode == 0 else ["control"]
if missed:
    print((control.stdout + control.stderr)[-6000:], flush=True)
for name, (edits, file, only) in list(faults.items())[share - 1 :: shares]:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(only, [file])
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
