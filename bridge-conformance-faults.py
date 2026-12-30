import subprocess, sys, os
R = "scripts/bridge-conformance.ts"
P = "scripts/bridge-conformance-files.ts"
T = "scripts/bridge-conformance-files.test.ts"
FAULTS = [
    ("cases compare the id of the case", R, "differences(withGivenIds(expected, actual, attachments), actual, at)", "differences(expected, actual, at)", "passes every probe and every case with a file"),
    ("a download asks with the id of the case", R, "engine.download({ source, attachment: { id: action.file, ...attachment }", "engine.download({ source, attachment: { ...attachment, id: action.file }", "passes every probe and every case with a file"),
    ("a new id is taken each time", R, "const known = given.get(place) ?? file;", "const known = file;", "fails if a file has another id the next time"),
    ("two files may share an id", R, 'if (earlier.some((held) => isObject(held) && held["id"] === file["id"])) return', "if (earlier.length < 0) return", "fails if two files of a message share an id"),
    ("the probes ask with their own id", P, "id: givenIds.get(engine) ?? file.id", "id: file.id", "passes every probe and every case with a file"),
]
def run(name):
    done = subprocess.run(["bun", "test", "--timeout", "60000", T, "-t", name], capture_output=True, text=True, env={**os.environ, "CLAUDECODE": ""}, timeout=300)
    return done.returncode, done.stdout + done.stderr
def main():
    os.chdir(sys.argv[1])
    chosen = FAULTS[int(sys.argv[2])::int(sys.argv[3])]
    bad = 0
    for name, file, old, new, test in chosen:
        source = open(file).read()
        if source.count(old) != 1:
            print("NO SINGLE MATCH", name); bad += 1; continue
        try:
            open(file, "w").write(source.replace(old, new))
            code, text = run(test)
        finally:
            open(file, "w").write(source)
        red = code != 0 and "(fail)" in text
        bad += not red
        print("FAULT", "red" if red else "GREEN", name, flush=True)
        if not red: print(text[-2000:])
    return bad > 0
sys.exit(main())
