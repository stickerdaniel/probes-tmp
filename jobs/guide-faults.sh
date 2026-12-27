bun run --cwd apps/desktop check > /dev/null 2>&1; echo "check $?"
unit() { bun test --timeout 120000 ./apps/desktop/src/effect/signed-out-guide.test.ts; }
engine() { bun test --timeout 120000 ./apps/engine/src/guides.test.ts -t "are named only"; }
api() { bun test --timeout 120000 ./api ./packages/actions; }
missed=""
control() { if "$1" > out.txt 2>&1; then echo "control $1 green: $(grep -E '^ *[0-9]+ pass' out.txt)"; else echo "control $1 RED"; tail -40 out.txt; missed="$missed control-$1"; fi; }
fault() { name=$1; file=$2; old=$3; new=$4; run=$5; n=$(grep -cF -- "$old" "$file"); [ "$n" -ge 1 ] || { echo "$name hits nothing"; missed="$missed $name"; return; }
  OLD=$old NEW=$new python3 -I -c 'import os,sys;p=sys.argv[1];s=open(p).read();open(p,"w").write(s.replace(os.environ["OLD"],os.environ["NEW"],1))' "$file"
  if "$run" > out.txt 2>&1; then echo "$name: GREEN"; missed="$missed $name"; else echo "$name: exit 1, $(grep -E '^ *[0-9]+ fail' out.txt)"; grep -E '^\(fail\)' out.txt; fi
  git checkout -q -- "$file"; }
control unit; control engine
fault another-name-for-a-button docs/guides/signed-out.md 'Select "Sign in again"' 'Select "Repair"' unit
fault another-name-for-a-state apps/desktop/src/effect/account-state.ts 'word: "Check needed"' 'word: "Security check"' unit
fault the-guide-is-not-named apps/engine/src/guides.ts ', signedOut: "signed-out.txt"' '' engine
echo "missed:$missed"; [ -z "$missed" ]
