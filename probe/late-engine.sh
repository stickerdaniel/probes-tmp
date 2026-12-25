#!/usr/bin/env bash
set -uo pipefail
main=apps/engine/src/main.ts; rows=apps/engine/test/installed-command.ts
cp $rows "$RUNNER_TEMP/rows.ts"; cp $main "$RUNNER_TEMP/main.ts"
{ echo 'if (process.argv.includes("daemon")) await Bun.sleep(1_500);'; cat "$RUNNER_TEMP/main.ts"; } > $main
for state in new old; do
  [ $state = old ] && sed -i 's/await until(() => answering(layout.engine, env), 20_000, "The answer of the engine that the desktop app starts");/await until(async () => (await layout.shells()) === 1, 20_000, "The start of the desktop app");/' $rows
  bun run e2e:command > "$RUNNER_TEMP/late.log" 2>&1; echo "LATE ENGINE, $state row: exit $?"
  grep -aE '^FAIL|no console, no input|^rows:' "$RUNNER_TEMP/late.log" | cut -c1-560
done
cp "$RUNNER_TEMP/rows.ts" $rows; cp "$RUNNER_TEMP/main.ts" $main
exit 0
