#!/bin/bash
# usage: run.sh <checks|unit|browser|fixture|boundary> <count> <none>
set -uo pipefail
mode=$1 count=$2
out=$RUNNER_TEMP/kept; mkdir -p "$out"
rm -rf probe
on_desktop() {
  if [ "$RUNNER_OS" = Linux ]; then
    xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c 'openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q "window id"; do sleep 0.1; done; "$@"' desktop "$@"
  else
    "$@"
  fi
}
code=0
round() {
  local name=$1; shift
  "$@" > "$out/$name.log" 2>&1; local one=$?
  [ $one = 0 ] || code=1
  { echo "$name exit $one"; grep -E '^ *[0-9]+ (pass|skip|fail)$|^\(fail\)' "$out/$name.log" | sort | uniq -c; } | tee -a "$out/result.txt"
  [ $one = 0 ] || tail -60 "$out/$name.log"
}
case $mode in
  checks) for check in lint typecheck check:boundaries check:api check:desktop; do round "${check/:/-}" bun run "$check"; done ;;
  unit) for n in $(seq "$count"); do round "unit-$n" bun test --timeout 60000 ./packages ./apps/engine ./api; done ;;
  browser) for n in $(seq "$count"); do round "browser-$n" on_desktop bun run e2e:browser; done ;;
  fixture) for n in $(seq "$count"); do SECONDS=0; round "fixture-$n" on_desktop bun run e2e:fixture; echo "fixture-$n took $SECONDS s" | tee -a "$out/result.txt"; grep -E "whose tab closes after the site counted|raise " "$out/fixture-$n.log" | sort -u | cut -c1-260 | tee -a "$out/result.txt"; done ;;
  executor) for n in $(seq "$count"); do round "executor-$n" on_desktop bun run e2e:executor; done ;;
  start) round start bun test --timeout 60000 ./apps/engine/src/installation-check.test.ts ./apps/engine/src/uncaught.test.ts ;;
  logs) round logs bun test --timeout 60000 ./apps/engine/src/log.test.ts ./apps/engine/src/home-folder.test.ts ./apps/engine/src/terminal.test.ts ./packages/core/log.test.ts ;;
  hundred) for n in $(seq "$count"); do round "hundred-$n" bun test --timeout 60000 -t "100 connections with one error each" ./apps/engine/src/log.test.ts; done; grep -hoE "failed with error [0-9]+" "$out"/hundred-*.log | sort | uniq -c | tee -a "$out/result.txt" ;;
  lost) for n in $(seq "$count"); do round "lost-$n" bun apps/engine/test/lost-codes.ts "${LOST_SECONDS:-40}"; cat "$out/lost-$n.log" | tee -a "$out/result.txt"; done ;;
  rest) round rest bun apps/engine/test/at-rest.ts; cat "$out/rest.log" | tee -a "$out/result.txt" ;;
  other) round other bun apps/engine/test/other-user.ts; cat "$out/other.log" | tee -a "$out/result.txt" ;;
  codes) for n in $(seq "$count"); do round "codes-$n" bun test --timeout 60000 ./apps/engine/src/windows/ffi.test.ts; done ;;
  dial) for n in $(seq "$count"); do round "dial-$n" bun test --timeout 60000 ./apps/engine/src/dial.test.ts; done ;;
  shared) round shared bun test --timeout 60000 ./packages/core/dispatcher.test.ts ./apps/engine/src/client-profiles.test.ts ;;
  boundary) for n in $(seq "$count"); do round "boundary-$n" bun run e2e:local-boundary; done ;;
  compiled) round compiled-end bun apps/engine/test/compiled-end.ts; cut -c1-400 "$out/compiled-end.log" | tail -12 >> "$out/result.txt" ;;
  generate)
    git fetch -q --depth=1 origin ownmcp-repeat-base || code=1
    round compare-committed bun scripts/action-schema.ts --compare --base FETCH_HEAD; cat "$out/compare-committed.log"
    round reports bun scripts/check-boundaries-api.ts --write-api-reports
    round actions bun scripts/action-schema.ts
    round compare bun scripts/action-schema.ts --compare --base FETCH_HEAD
    round style-keys bun run check:style-keys
    round format-schemas bun test --timeout 60000 ./packages/format/schema.test.ts ./api
    git add -A -N api scripts packages; git diff -- api scripts packages > "$out/generated.patch"; git diff --stat -- api scripts packages | tee -a "$out/result.txt" ;;
esac
exit $code
