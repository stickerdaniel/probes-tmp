#!/usr/bin/env bash
set -uo pipefail
launch=apps/engine/src/launch.ts; shim=apps/engine/src/shim.ts; engine=apps/engine/src/engine.test.ts; start=apps/engine/src/start.test.ts
fault() {
  local name=$1 file=$2 edit=$3; shift 3
  cp "$file" "$RUNNER_TEMP/kept-file"
  sed -i "$edit" "$file"
  if cmp -s "$file" "$RUNNER_TEMP/kept-file"; then echo "FAULT $name: THE EDIT CHANGED NOTHING"; return; fi
  "$@" > "$RUNNER_TEMP/fault.log" 2>&1; local code=$?
  echo "FAULT $name: exit $code"
  grep -aE '^FAIL|^\(fail\)|✗|^rows:|^ *[0-9]+ (pass|fail)' "$RUNNER_TEMP/fault.log" | cut -c1-420
  cp "$RUNNER_TEMP/kept-file" "$file"
}
fault "no --background" $launch 's/\["--background"\]/[]/' bun run e2e:skeleton
fault "folder of the caller" $launch 's/homedir()/process.cwd()/g' bun run e2e:skeleton
if [ "$RUNNER_OS" = Windows ]; then
  fault "start with inheritance (the state before)" $launch 's/system === "win32"/system !== system/' bun run e2e:command
  fault "inherit flag set in CreateProcessW" packages/browser/windows.ts 's/null, null, 0, detachedProcess/null, null, 1, detachedProcess/' bun run e2e:command
else
  fault "descriptor kept open" $launch 's/stdout: "ignore"/stdout: "inherit"/' bun run e2e:command
fi
fault "command window 10 s" $shim 's/commandWindow = Duration.seconds(30)/commandWindow = Duration.seconds(10)/' bun test --timeout 60000 $engine $start
fault "fixed sentence" $launch 's/\${Duration.toSeconds(window)}/10/' bun test --timeout 60000 $engine $start
exit 0
