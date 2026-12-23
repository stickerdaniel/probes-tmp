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
planted long-line 'if (line.length > longestLine) return unavailable("Indeterminate");=>>'
planted any-text '/^[0-9a-f]{64}\n$/u.test(text)=>>text.length > 0'
planted no-default 'if (status === statuses.noDefaultKeychain || status === statuses.noSuchKeychain) return unavailable("DefaultAbsent");=>>'
planted key-argument '["-i"], line);=>>["add-generic-password", ...itemOf(ref), "-w", Buffer.from(key).toString("hex")]);'
planted longer-limit 'const limit = "5 seconds";=>>const limit = "5 minutes";'
planted keyring-asks 'keyring: Effect.sync(keyring),=>>keyring: Effect.andThen(ran(["find-generic-password", "-s", service, "-w"]), Effect.sync(keyring)),'
planted item-not-asked 'itemKeyring(ref) ?? keyring()=>>keyring()'
planted default-first '() => itemKeyring(ref) ?? keyring()=>>() => { const state = keyring(); return state._tag === "Ready" ? (itemKeyring(ref) ?? state) : state; }'
planted removal-not-asked 'remove: (ref) => answered(keyringFor(ref),=>>remove: (ref) => answered(keyring,'
planted absent-item-locked 'if (item === undefined) return undefined;=>>if (item === undefined) return unavailable("ItemLocked");'
