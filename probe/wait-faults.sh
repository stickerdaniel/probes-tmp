#!/usr/bin/env bash
set -uo pipefail
shim=apps/engine/src/shim.ts; launch=apps/engine/src/launch.ts; keep=${RUNNER_TEMP:-$(mktemp -d)}
unit() { ${WRAP:-} bun test --timeout 60000 ./apps/engine/src/start.test.ts ./apps/engine/src/shim.test.ts ./apps/engine/src/engine.test.ts; }
skeleton() { ${WRAP:-} bun run e2e:skeleton; }
fault() {
  local name=$1 file=$2 edit=$3; shift 3
  cp $file "$keep/kept"; sed -i "$edit" $file; cmp -s $file "$keep/kept" && echo "FAULT $name: THE EDIT CHANGED NOTHING"
  for check in "$@"; do $check > "$keep/fault.log" 2>&1; echo "FAULT $name, $check: exit $?"; grep -aE '^\(fail\)|^FAIL|^ *[0-9]+ (pass|fail)$|^rows:' "$keep/fault.log" | sort -u | cut -c1-330; done
  cp "$keep/kept" $file
}
fault "the limit is 30 s" $shim 's/stdioWindow = Duration.seconds(25)/stdioWindow = Duration.seconds(30)/' unit
fault "the end of stdin is ignored" $shim 's/Effect.raceFirst(callerLeft, Effect.retry(\(.*\)absentRetry })))),/Effect.retry(\1absentRetry }))),/' unit skeleton
fault "the end of stdin stops the app too" $shim 's/Effect.andThen(inWindow, DesktopApp/Effect.andThen(Effect.raceFirst(callerLeft, Effect.andThen(Effect.sleep(1), inWindow)), DesktopApp/' unit
fault "early bytes are dropped" $shim 's/void held.push(chunk)/undefined/' unit skeleton
fault "late bytes overtake early ones" $shim '/write = async (chunk) => {/,/};/s/        await flushed;//' unit
fault "the program says that it still waits" $shim 's/const callerLeft = Effect.andThen(Effect.promise(() => input.ended), Effect.fail(new InputEnded()));/const callerLeft = Effect.raceFirst(Effect.andThen(Effect.promise(() => input.ended), Effect.fail(new InputEnded())), Effect.andThen(Effect.sleep("10 seconds"), Effect.andThen(Effect.sync(() => console.error("Still waiting for OwnMCP.")), Effect.never)));/' skeleton
fault "the end of stdin gives no reason" $shim 's/Effect.andThen(Effect.promise(() => input.ended), Effect.fail(new InputEnded()))/Effect.andThen(Effect.promise(() => input.ended), notRunning)/; s/Effect.Effect<never, InputEnded>/Effect.Effect<never, DesktopAppNotRunning>/g' skeleton
fault "the app ends with the program" $launch 's/detached: true/detached: false/; s/(handle) => handle.unref/() => Effect.void/' skeleton
exit 0
