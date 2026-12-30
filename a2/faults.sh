#!/bin/bash
here=$(cd "$(dirname "$0")" && pwd); files=$1; shift; missed=0
for name in "$@"; do
  python3 "$here/fault.py" "$name" || exit 2
  timeout 400 bun run test $files > "/tmp/$name.log" 2>&1; code=$?
  echo "== $name exit $code"; grep -E '^\(fail\)| pass$| fail$' "/tmp/$name.log" | cut -c1-230 | sort -u | head -12
  [ $code -ne 0 ] || missed=1
  git checkout -q -- apps packages
done
exit $missed
