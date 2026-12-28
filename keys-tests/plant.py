keys = 'release/registry/keys.ts'
publish = 'release/registry/workflows/publish.yml'
refresh = 'release/registry/workflows/refresh.yml'
test = lambda file, name: (f'./release/registry/{file}.test.ts', name)
hidden = test('keys', 'reach no argument, no output and no file')

F = {
    '1 online key in an argument': (keys, '"--repo", repository], { input: secret }', '"--repo", repository, "--body", secret], { input: secret }', hidden),
    '1 root key in the output': (keys, 'console.log(`${name} is in the vault', 'console.log(`${secret} ${name} is in the vault', hidden),
    '1 root key in a file': (keys, '    { file: at(line, "roots", `${version}.root.json`), text },', '    { file: at(line, "root.pem"), text: signers[0].private.export({ format: "pem", type: "pkcs8" }).toString() },\n    { file: at(line, "roots", `${version}.root.json`), text },', hidden),
    '1 key in the error text': (keys, 'failed: ${command[0]} ended', 'failed for ${input}: ${command[0]} ended', test('keys', 'stay out of the error')),
    '1 error text of the command itself': (keys, 'stdout: "pipe", stderr: "ignore"', 'stdout: "pipe", stderr: "inherit"', test('keys', 'stay out of the error')),
    '2 vault copy is not compared': (keys, '[["vault", () => vaultKey({ name, reference })], ["keychain"', '[["keychain"', test('keys', 'become no root when the copy')),
    '2 keychain copy is not compared': (keys, ', ["keychain", () => keychainKey(line, name)]] as const', '] as const', test('keys', 'become no root when the copy')),
    '3 stored key is not taken again': (keys, 'return waiting[0] ?? ed25519();', 'return ed25519();', test('keys', 'complete after a stop')),
    '3 stopped before the move to the folder': (keys, 'if (entry?.folder !== vaultFolder)', 'if (entry === undefined)', test('keys', 'complete after a stop')),
    '3 stops at an entry of the first start': (keys, ', allowed: exits.keychainItemExists', '', test('keys', 'complete after a stop')),
    '3 old key counts as the waiting one': (keys, 'held.filter(({ keyid }) => !known.includes(keyid))', 'held', test('keys', 'complete after a stop')),
    '5 lost copy stays lost': (keys, 'if (last !== undefined) store(line, heldKey(line, rootKeyOf(last)));', 'if (last !== undefined) heldKey(line, rootKeyOf(last));', 'drill'),
    '5 leaked root key stays': (keys, '    signers.unshift(key);\n', '', 'drill'),
    '5 leaked online key stays': (keys, 'isOnline ? newOnline(line) : await heldOnline(line, last, old)', 'await heldOnline(line, last, old)', 'drill'),
    '5 new root keeps the old date': (keys, '[before.length + 1, expiry()]', '[before.length + 1, before.at(-1)?.signed.expires ?? expiry()]', 'drill'),
    '6 push to main signs': (publish, " && github.event_name == 'workflow_dispatch'", '', test('workflows', 'signed on a start by hand alone')),
    '6 other branch signs': (publish, "github.ref == 'refs/heads/main' && github.event_name", 'github.event_name', test('workflows', 'signed on a start by hand alone')),
    '7 job may start workflows': (publish, '    environment: registry-publish\n    permissions:\n      contents: write\n', '    environment: registry-publish\n    permissions:\n      contents: write\n      actions: write\n', test('workflows', 'no workflow can start another one')),
    '7 workflow may write everything': (refresh, 'permissions:\n  contents: read\n\nenv:', 'permissions: write-all\n\nenv:', test('workflows', 'no workflow can start another one')),
    '8 other release before the signature passes': (publish, 'if [ "$now" != "base=$BASE" ]; then', 'if false; then', test('approval', 'is worth no release any more')),
    '8 refused push names no next step': (publish, '            else\n              echo "::error::Another release was served first. Start publish.yml again."', '            else\n              echo "::error::Another release was served first."', test('workflows', 'the second of two releases')),
    '8 refused push stays green': (publish, '            fi\n            exit 1\n', '            fi\n', test('workflows', 'the second of two releases')),
    'foreign root in capitals is overlooked': ('release/registry/root.ts', 'signatures.find(({ sig }) => verify(', 'signatures.find(({ keyid: own, sig }) => own === keyid && verify(', test('root', '')),
    'changed list is signed again': (keys, 'if (signed(list, [old]) !== text)', 'if (text === "")', test('keys', 'sign no list')),
    'environment with an approval passes': (keys, 'if (rules.some(({ type }) => type === "required_reviewers")) throw', 'if (rules.length > 9) throw', test('keys', 'wait until each environment')),
    '5 make replaces the online keys of the other line': (keys, "  const made = keys.map(", "  names.filter((line) => !open.includes(line)).map(newOnline);\n  const made = keys.map(", "drill"),
    'make takes a line with a real root': (keys, """(text.startsWith('{"placeholder"') ? [line] : [])""", """(held.some((one) => one.text.startsWith('{"placeholder"')) ? [line] : [])""", test("keys", "of a lost line")),
    'make goes on with two real roots': (keys, "if (open.length === 0) throw", "if (false) throw", test("keys", "stay as they are when make meets")),
    'a failed read looks like another key': (keys, "if (read()?.keyid !== key.keyid)", "if ((() => { try { return read()?.keyid; } catch { return undefined; } })() !== key.keyid)", test("keys", "are taken again when the vault is gone")),
    'make forgets a key that the keychain alone holds': (keys, "[...vaultEntries(line).map(vaultKey), keychainKey(line)]", "[...vaultEntries(line).map(vaultKey)]", test("keys", "of a stopped make are taken")),
    'make forgets a key that the vault alone holds': (keys, "[...vaultEntries(line).map(vaultKey), keychainKey(line)]", "[keychainKey(line)]", test("keys", "of a stopped make are taken")),
    'an overtaken release goes on': (publish, """Start publish.yml again."
            exit 1
          fi
      - name: Build recipes.json""", """Start publish.yml again."
          fi
      - name: Build recipes.json""", test("approval", "is worth no release any more")),
    'any commit signs': (publish, 'if [ "$READ" != "$GITHUB_SHA" ]; then', "if false; then", test("workflows", "names the commit of its own build")),
    'a start without the input signs': (publish, " && inputs.commit != ''", "", test("workflows", "signed on a start by hand alone")),
    'the summary names no commit': (publish, 'echo "Commit $(git -C registry rev-parse HEAD)"; echo; ', "", test("approval", "")),
    'characters after a signature pass': ("release/registry/root.ts", 'sig: Buffer.from(found.sig, "hex").toString("hex")', "sig: found.sig", test("root", "is the exact text of keys.ts")),
    'an entry with a user name is overlooked': (keys, r"(?:\\n {2}.*)*?", "", test("keys", "are found in the vault beside")),
}
import re, subprocess, sys
root = sys.argv[2] if len(sys.argv) > 2 else None
if sys.argv[1] == "count":
    import os; os.chdir(root)
    for n, (f, o, w, _) in F.items():
        c = open(f).read().count(o)
        if c != 1: print("LOST", c, n)
    print(len(F)); sys.exit()
group = lambda i, f, t: "drill" if t == "drill" else "publish" if f != keys else f"keys{i % 2}"
mine = [(n, *v) for i, (n, v) in enumerate(F.items()) if group(i, v[0], v[3]) == sys.argv[1]]
bad = 0
for name, file, old, new, t in mine:
    text = open(file).read()
    if text.count(old) != 1: bad += 1; print("LOST ", name, flush=True); continue
    open(file, "w").write(text.replace(old, new))
    if t == "drill": words = ["bun", "--no-install", "scripts/release/registry-drill.ts", "apps/desktop/target/debug/examples/check"]
    else: words = ["bun", "test", "--timeout", "60000", t[0], *(["-t", t[1]] if t[1] else [])]
    ran = subprocess.run(words, capture_output=True, text=True, timeout=300)
    open(file, "w").write(text)
    out = ran.stdout + ran.stderr
    fails = [re.sub(r" \[.*", "", l)[:150] for l in out.splitlines() if l.startswith(("(fail)", "FAIL")) or re.search(r"error: keys\.ts ", l)]
    ok = ran.returncode != 0 and fails; bad += not ok
    print("red  " if ok else "GREEN", name, "| exit", ran.returncode, "|", " & ".join(dict.fromkeys(fails)) or out[-300:].replace("\n", " "), flush=True)
print(f"ALL RED {len(mine)}" if bad == 0 else f"{bad} NOT RED"); sys.exit(bad != 0)
