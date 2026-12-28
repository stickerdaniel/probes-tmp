import os, re, subprocess, sys
names = {}
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "faults.py")).read(), names)
bad = 0
for name, (file, old, new, test) in names["F"].items():
    text = open(file).read()
    if text.count(old) != 1:
        bad += 1; print("LOST ", name, text.count(old), flush=True); continue
    open(file, "w").write(text.replace(old, new))
    ran = subprocess.run(["bun", "test", "--timeout", "60000", test], capture_output=True, text=True, timeout=300)
    open(file, "w").write(text)
    out = ran.stderr + ran.stdout
    fails = [re.sub(r" \[.*", "", l[7:])[:120] for l in out.splitlines() if l.startswith("(fail)")]
    why = [l.strip()[:220] for l in out.splitlines() if re.match(r"\s*(error:|[+-] |Expected|Received)", l)]
    bad += ran.returncode == 0
    print("red  " if ran.returncode else "GREEN", name, "|", " & ".join(fails), "||", " / ".join(why[:6]), flush=True)
print("ALL RED" if bad == 0 else f"{bad} NOT RED"); sys.exit(bad != 0)
