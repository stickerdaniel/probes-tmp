#!/usr/bin/env bash
set -uo pipefail
run() { "$@" > "$RUNNER_TEMP/fault.log" 2>&1; echo "FAULT $name: exit $?"; grep -aE '^FAIL|^rows:' "$RUNNER_TEMP/fault.log" | cut -c1-420; }
name="start with inheritance (the state before)"; sed -i 's/system === "win32"/system !== system/' apps/engine/src/launch.ts; git diff --stat; run bun run e2e:command; git checkout -q apps/engine/src/launch.ts
name="launcher needs an output"; sed -i 's/    pub fn keep_standard_handles_private() {/    pub fn keep_standard_handles_private() {\n        if unsafe { GetStdHandle(STD_HANDLES[1]) }.is_null() {\n            std::process::exit(9)\n        }/' apps/engine/launcher/src/lib.rs; git diff --stat; run bun run e2e:command; git checkout -q apps/engine/launcher/src/lib.rs
exit 0
