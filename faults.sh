cd "$REPO"
plant() {
  name=$1 file=$2 old=$3 new=$4; shift 4
  OLD="$old" NEW="$new" python3 - "$file" <<'P'
import os, sys
path = sys.argv[1]
text = open(path, newline="").read()
assert text.count(os.environ["OLD"]) == 1, (path, os.environ["OLD"], text.count(os.environ["OLD"]))
open(path, "w", newline="").write(text.replace(os.environ["OLD"], os.environ["NEW"]))
P
  "$@" > ../fault.log 2>&1; code=$?
  echo "RESULT $([ $code = 0 ] && echo 1 || echo 0) FAULT $name (test exit $code)"
  grep -aE '^\(fail\)|^FAIL' ../fault.log | head -3 | cut -c1-200
  git checkout -q -- "$file"
}
M=apps/engine/src/clients/bundle.ts
unit="bun test --timeout 60000 ./apps/engine/src/clients/bundle.test.ts"
reports="bun test ./packages/actions/reports.test.ts"
plant another-icon $M 'Buffer.from(icon.png, "base64")' 'Buffer.from("another picture")' $unit
plant no-offset $M 'place.writeUInt32LE(start, 10);' '' $unit
plant one-member $M 'end.writeUInt16LE(all.length, 6);' 'end.writeUInt16LE(1, 6);' $unit
plant no-icon-name $M '  icon: iconName,
' '' $unit
plant old-path packages/actions/reports.ts 'choose the file.`, step.after' 'choose the entry.`, step.after' $reports
