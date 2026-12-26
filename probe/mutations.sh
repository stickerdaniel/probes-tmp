#!/bin/bash
set -u
cd "$1"; out=$2; mkdir -p "$out"
file=packages/mirror/credential-darwin.ts
planted() {
  local name=$1 copy=$RUNNER_TEMP/fault-$1
  cp -Rc . "$copy"
  python3 - "$copy/$file" "$2" <<'PY' || { echo "FAULT $name NOT PLANTED"; return; }
import sys
path, script = sys.argv[1:]
text = open(path).read()
before, after = script.split("=>>", 1)
assert text.count(before) >= 1, before
open(path, "w").write(text.replace(before, after))
PY
  (cd "$copy" && bun test --timeout 60000 packages/mirror/credential-darwin.test.ts) > "$out/$name.txt" 2>&1
  echo "FAULT $name exit $? red: $(grep -E '^\(fail\)' "$out/$name.txt" | cut -c8-110 | tr '\n' '|')" | tee -a "$out/faults.txt"
  sudo pkill -x SecurityAgent; rm -rf "$copy"; sleep 1
}
planted remove-from-default 'remove: (ref) => answered(placeFor(ref),=>>remove: (ref) => answered(defaultPlace,'
planted lookup-in-default 'answered(placeFor(ref), (code, text)=>>answered(defaultPlace, (code, text)'
planted delete-without-file '["delete-generic-password", ...itemOf(ref), file]=>>["delete-generic-password", ...itemOf(ref)]'
planted find-without-file '"-w", file]=>>"-w"]'
planted add-without-file ' ${quoted(file)}\n`=>>\n`'
planted no-reread 'preferencesReread();=>>'
planted no-lock-check 'if (locked) return unavailable(whenLocked);=>>'
planted key-as-argument 'ran(["-i"], line)=>>ran(["add-generic-password", ...itemOf(ref), "-w", Buffer.from(key).toString("hex"), file])'
planted no-escape '.replaceAll(/["\\]/gu, "\\$&")=>>'
planted no-line-limit 'Buffer.byteLength(line) > longestLine=>>false'
planted no-timeout 'Effect.timeoutOption(limit)=>>Effect.map(Option.some)'
planted no-kill 'Effect.sync(() => child.kill())=>>Effect.void'
planted overwrite 'add-generic-password ${itemOf=>>add-generic-password -U ${itemOf'
planted any-hex-case '[0-9a-f]{64}=>>[0-9a-fA-F]{64}'
planted no-duplicate ' || code === exits.duplicate=>>'
planted wrong-lock-cause 'placeOf(held, "ItemLocked")=>>placeOf(held, "DefaultLocked")'
planted settled-missing 'settled._tag === "Missing" ? unavailable("Indeterminate") : settled=>>settled'
