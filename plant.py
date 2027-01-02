import json, pathlib, runpy, subprocess, sys
shard, shards, test = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
faults = runpy.run_path("coh/faults.py")["F"]
mine = [item for at, item in enumerate(faults.items()) if at % shards == shard]
def run(extra):
    done = subprocess.run(f"timeout 900 {test} {extra}", shell=True, executable="/bin/bash", capture_output=True, text=True)
    return done.returncode, done.stdout + done.stderr
def changes(value):
    return [value] if isinstance(value, tuple) else list(value)
def extra(value):
    return " ".join(change[3] for change in changes(value) if len(change) > 3)
green, bad = {}, 0
for name, value in mine:
    more = extra(value)
    if more not in green:
        code, text = run(more)
        green[more] = code == 0 and " pass" in text
        if not green[more]:
            print(f"CONTROL RED {more}\n{text[-3000:]}", flush=True)
    if not green[more]:
        print(f"FAULT {name}: SKIPPED, its test is red without the fault", flush=True); bad += 1; continue
    saved, fits = {}, True
    for file, old, new, *_ in changes(value):
        path = pathlib.Path(file); source = path.read_text(); saved.setdefault(path, source)
        if source.count(old) != 1:
            print(f"FAULT {name}: DOES NOT FIT, the old text stands {source.count(old)} times in {file}", flush=True); fits = False; break
        path.write_text(source.replace(old, new))
    code, text = run(more) if fits else (0, "")
    for path, source in saved.items(): path.write_text(source)
    if not fits: bad += 1; continue
    red = code != 0 and "(fail)" in text
    print(f"FAULT {name}: {'RED' if red else 'GREEN, MISSED' if code == 0 else 'NO PROOF'} (exit {code})", flush=True)
    lines = text.splitlines()
    shown = [line[:240] for line in lines if "(fail)" in line or "error:" in line or line.startswith(("- ", "+ ", "-  ", "+  ", "Expected", "Received"))]
    print("\n".join("    " + line for line in shown[:24]), flush=True)
    bad += not red
print(f"SHARD {shard}: {len(mine)} faults, {bad} without a proof", flush=True)
sys.exit(1 if bad else 0)
