#!/bin/bash
alone='raise brings|leave the window of b in front|closes the window of a themselves|closes the last page'
first='M1: a signed in once through a cookie with an expiry'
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
case $1 in
  serial) part all "$fixture" "$browsers" ./apps/engine/test/fixture/*.ts ;;
  parallel)
    part fixture-browser "$fixture"
    part parallel --parallel=2 -t "^(?!.*($alone))" "$browsers" ./apps/engine/test/fixture/*.ts
    part alone -t "$alone" "$browsers"
    ;;
  alone-fresh) part alone -t "$alone" "$browsers" ;;
  alone-after-serial)
    part others -t "^(?!.*($alone))" "$browsers"
    part alone -t "$alone" "$browsers"
    ;;
  whole-browsers) part browsers "$browsers" ;;
  first-unloaded) part first --rerun-each 20 -t "$first" "$browsers" ;;
  first-loaded)
    (while [ ! -e stop-load ]; do bun test --timeout 120000 ./apps/engine/test/fixture/*.ts > load.txt 2>&1; done) &
    part first --rerun-each 20 -t "$first" "$browsers"
    touch stop-load
    ;;
esac
exit $failed
