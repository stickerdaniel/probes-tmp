#!/usr/bin/env bash
set -uo pipefail
f=apps/engine/src/cli.ts
fault() { cp $f "$RUNNER_TEMP/cli.ts"; sed -i "$2" $f; cmp -s $f "$RUNNER_TEMP/cli.ts" && echo "FAULT $1: THE EDIT CHANGED NOTHING"; bun test --timeout 60000 apps/engine/src/start.test.ts > "$RUNNER_TEMP/fault.log" 2>&1; echo "FAULT $1: exit $?"; grep -aE '^\(fail\)|^ *[0-9]+ (pass|fail)' "$RUNNER_TEMP/fault.log"; cp "$RUNNER_TEMP/cli.ts" $f; }
fault "no sign of life" 's/raceFirst(reach(endpoint, commandWindow), saysItStillWaits)/raceFirst(reach(endpoint, commandWindow), Effect.never)/'
fault "the line comes after 5 s" 's/"10 seconds"/"5 seconds"/'
fault "the line comes after 15 s" 's/"10 seconds"/"15 seconds"/'
fault "the line comes again and again" 's/Effect.andThen(Console.error("Still waiting for OwnMCP."), Effect.never)/Effect.forever(Effect.andThen(Console.error("Still waiting for OwnMCP."), Effect.sleep("5 seconds")))/'
fault "the line comes after the answer too" 's/acquireRelease(reached, /acquireRelease(Effect.andThen(Effect.forkChild(saysItStillWaits), reach(endpoint, commandWindow)), /'
exit 0
