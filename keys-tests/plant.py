import os, re, subprocess, sys
keys, publish = "release/registry/keys.ts", "release/registry/workflows/publish.yml"
F = {
 "make takes a line with a real root": (keys, """(text.startsWith('{"placeholder"') ? [line] : [])""", """(held.some((one) => one.text.startsWith('{"placeholder"')) ? [line] : [])""", "keys"),
 "make goes on with two real roots": (keys, "if (open.length === 0) throw", "if (false) throw", "keys"),
 "a failed read looks like another key": (keys, "if (read()?.keyid !== key.keyid)", "if ((() => { try { return read()?.keyid; } catch { return undefined; } })() !== key.keyid)", "keys"),
 "make forgets a key that the keychain alone holds": (keys, "[...vaultEntries(line).map(vaultKey), keychainKey(line)]", "[...vaultEntries(line).map(vaultKey)]", "keys"),
 "make forgets a key that the vault alone holds": (keys, "[...vaultEntries(line).map(vaultKey), keychainKey(line)]", "[keychainKey(line)]", "keys"),
 "an overtaken release goes on": (publish, """            echo "::error::Another release was served first. Start publish.yml again."
            exit 1
          fi
      - name: Build recipes.json""", """            echo "::error::Another release was served first. Start publish.yml again."
          fi
      - name: Build recipes.json""", "workflows"),
 "an overtaken release is not named": (publish, """if [ "$now" != "base=$BASE" ]; then
            echo "::error::Another release was served first. Start publish.yml again.\"""", """if [ "$now" != "base=$BASE" ]; then
            echo "::error::Stopped.\"""", "workflows"),
 "the comparison is gone": (publish, 'if [ "$READ" != "$GITHUB_SHA" ]; then', "if false; then", "workflows"),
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
