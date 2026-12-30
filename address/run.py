import json, pathlib, subprocess, sys
faults = json.loads(pathlib.Path(sys.argv[1]).read_text())
command = ["bun", "test", "--timeout", "60000", "release/registry/workflows.test.ts", "-t", "use one address"]
def run():
    done = subprocess.run(command, capture_output=True, text=True)
    return done.returncode, done.stdout + done.stderr
code, text = run()
print("without a fault | exit", code)
wrong = code != 0 or " 1 pass" not in text
for name, file, old, new in faults:
    path = pathlib.Path(file)
    before = path.read_text()
    assert before.count(old) == 1, (name, before.count(old))
    path.write_text(before.replace(old, new))
    code, text = run()
    path.write_text(before)
    red = code == 1 and "expect(received).toEqual(expected)" in text and " 1 fail" in text
    print(name, "| red" if red else "| MISSED\n" + text)
    wrong |= not red
sys.exit(wrong)
