#!/bin/bash
alone='raise brings|leave the window of b in front|closes the window of a themselves|closes the last page'
browsers=./apps/engine/test/browsers.ts
fixture=./packages/browser/test/fixture-browser.ts
failed=0
part() {
  local name=$1 start
  shift
  start=$(date +%s)
  bun test --timeout 120000 "$@" || failed=1
  echo "PART $name in $(( $(date +%s) - start )) s"
}
if [ "$1" = serial ]; then
  part all "$fixture" "$browsers" ./apps/engine/test/fixture/*.ts
else
  part fixture-browser "$fixture"
  part parallel --parallel=2 -t "^(?!.*($alone))" "$browsers" ./apps/engine/test/fixture/*.ts
  part alone -t "$alone" "$browsers"
fi
exit $failed
