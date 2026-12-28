import os, re, subprocess, sys
keys, publish = "release/registry/keys.ts", "release/registry/workflows/publish.yml"
F = {
 "the comparison is gone": (publish, 'if [ "$READ" != "$GITHUB_SHA" ]; then', "if false; then", "workflows"),
 "a start without the input signs": (publish, " && inputs.commit != ''", "", "workflows"),
 "the summary names no commit": (publish, 'echo "Commit $(git -C registry rev-parse HEAD)"; echo; ', "", "approval"),
 "an entry with a user name is overlooked": (keys, r"(?:\\n {2}.*)*?", "", "keys"),
}
bad = 0
for name, (file, old, new, test) in F.items():
    text = open(file).read()
    if text.count(old) != 1:
        bad += 1; print("LOST ", name, text.count(old), flush=True); continue
    open(file, "w").write(text.replace(old, new))
    ran = subprocess.run(["bun", "test", "--timeout", "60000", f"release/registry/{test}.test.ts"], capture_output=True, text=True, timeout=300)
    open(file, "w").write(text)
    out = ran.stderr + ran.stdout
    fails = [re.sub(r" \[.*", "", l[7:])[:140] for l in out.splitlines() if l.startswith("(fail)")]
    why = [l.strip()[:160] for l in out.splitlines() if re.match(r"\s*(error:|[+-] )", l)]
    bad += ran.returncode == 0
    print("red  " if ran.returncode else "GREEN", name, "|", " & ".join(fails), "||", " / ".join(why[:7]), flush=True)
print("ALL RED" if bad == 0 else f"{bad} NOT RED"); sys.exit(bad != 0)
