#!/bin/bash
set -u
cd "$1"; out=$2; mkdir -p "$out"
file=packages/mirror/credential-darwin.ts
test=packages/mirror/credential-darwin.test.ts
count=0
planted() {
  local name=$1 script=$2
  count=$((count + 1)); [ $((count % ${PARTS:-1})) = "${PART:-0}" ] || return 0
  local copy=$RUNNER_TEMP/fault-$name
  cp -Rc . "$copy"
  python3 - "$copy/$file" "$script" <<'PY'
import sys
path, script = sys.argv[1:]
text = open(path).read()
before, after = script.split("=>>", 1)
assert text.count(before) >= 1, f"no place for the fault: {before}"
open(path, "w").write(text.replace(before, after))
PY
  [ $? = 0 ] || { echo "FAULT $name NOT PLANTED" | tee -a "$out/faults.txt"; return; }
  (cd "$copy" && bun test --timeout 60000 "$test") > "$out/$name.txt" 2>&1
  echo "FAULT $name exit $? red: $(grep -E '^\(fail\)' "$out/$name.txt" | cut -c8-90 | tr '\n' '|')" | tee -a "$out/faults.txt"
  sudo pkill -x SecurityAgent; sleep 1
}
planted no-lock-check 'if (before._tag === "Unavailable") return before;=>>'
planted raw-key '-w ${Buffer.from(key).toString("hex")}=>>-w ${Buffer.from(key).toString("base64")}'
planted no-second-check 'return after._tag === "Unavailable" ? after : unavailable("Indeterminate");=>>return after._tag === "Never" ? after : unavailable("Indeterminate");'
planted tool-kept '(child) => Effect.sync(() => child.kill()),=>>() => Effect.void,'
planted duplicate-refused 'code === exits.done || code === exits.duplicate ? ready=>>code === exits.done ? ready'
planted long-line 'return Buffer.byteLength(line) > longestLine ? Effect.succeedNone : ran(["-i"], line);=>>return ran(["-i"], line);'
planted any-text '/^[0-9a-f]{64}\n$/u.test(text)=>>text.length > 0'
planted no-default 'absent.has(status) ? "DefaultAbsent" : "Indeterminate"=>>"Indeterminate"'
planted key-argument 'ran(["-i"], line)=>>ran(["add-generic-password", ...itemOf(ref), "-w", Buffer.from(key).toString("hex"), file])'
planted longer-limit 'const limit = "5 seconds";=>>const limit = "5 minutes";'
planted keyring-asks 'keyring: Effect.sync((): Keyring => {=>>keyring: Effect.map(ran(["find-generic-password", "-s", service, "-w"]), (): Keyring => {'
planted item-not-asked 'itemPlace(ref) ?? defaultPlace()=>>defaultPlace()'
planted default-first '() => itemPlace(ref) ?? defaultPlace()=>>() => { const state = defaultPlace(); return state._tag === "Open" ? (itemPlace(ref) ?? state) : state; }'
planted removal-not-asked 'remove: (ref) => answered(placeFor(ref),=>>remove: (ref) => answered(defaultPlace,'
planted absent-item-locked 'return keychain === undefined ? undefined :=>>return keychain === undefined ? unavailable("ItemLocked") :'
planted create-names-no-keychain ' ${quoted(file)}\n`=>>\n`'
planted lookup-names-no-keychain '"-w", file]=>>"-w"]'
planted removal-names-no-keychain '...itemOf(ref), file]=>>...itemOf(ref)]'
planted path-not-quoted '${quoted(file)}=>>${file}'
planted path-not-escaped 'file.replaceAll(/["\\]/gu, "\\$&")=>>file'
planted path-with-its-buffer 'name.toString("utf8", 0, length[0])=>>name.toString("utf8")'
planted preferences-not-reread 'const domain = new Int32Array(1);=>>return;
  const domain = new Int32Array(1);'
planted default-not-reread 'const defaultPlace = (): Place => {
  preferencesReread();=>>const defaultPlace = (): Place => {'
planted domain-not-restored 'SecKeychainSetPreferenceDomain(current);=>>'
