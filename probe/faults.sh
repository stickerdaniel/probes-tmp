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
planted lookup-any-code-missing 'code === exits.done ? keyIn(text) : code === exits.missing ? missing : undefined=>>code === exits.done ? keyIn(text) : missing'
planted removal-any-code-missing 'code === exits.done ? removal : code === exits.missing ? missing : undefined=>>code === exits.done ? removal : missing'
planted file-not-looked-at '(answer.value._tag !== "Missing" || (yield* isWhole(before.file)))=>>before.file.length > 0'
planted any-content-whole '(start) => start === signature,=>>() => true,'
planted unreadable-whole '() => false,=>>() => true,'
planted never-whole '(start) => start === signature,=>>() => false,'
