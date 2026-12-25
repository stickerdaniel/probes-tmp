#!/usr/bin/env bash
set -uo pipefail
red=0
ended() { for image in ownmcp-desktop.exe ownmcp-engine.exe ownmcp-stdio.exe ownmcp.exe; do MSYS_NO_PATHCONV=1 taskkill /F /T /IM $image > /dev/null 2>&1; done; sleep 3; }
step() { "$@"; local code=$?; [ $code = 0 ] || { echo "STEP RED exit $code: $*"; red=1; }; }
place="$(cygpath "$LOCALAPPDATA")/OwnMCP"; mode=$1
if [ "$mode" = proof ]; then mode=assistants; export CODEX_TIME=1 CODEX_ONCE=1; fi
step gh run download 51631781835 -R "$GITHUB_REPOSITORY" -n package-windows -D "$RUNNER_TEMP/package"
step powershell.exe -NoProfile -Command "Start-Process (Get-ChildItem '$(cygpath -w "$RUNNER_TEMP/package")\\*-setup.exe').FullName -ArgumentList '/S' -Wait"
[ "$mode" = assistants ] || step bun probe/first-start.ts
if [ "$mode" = assistants ]; then
  mkdir -p "$RUNNER_TEMP/tools"
  (cd "$RUNNER_TEMP/tools" && echo '{}' > package.json && bun add --ignore-scripts @openai/codex@0.179.0 @anthropic-ai/claude-code@2.1.333) || { echo "STEP RED: the assistants were not installed"; red=1; }
  step bun build --compile --windows-hide-console probe/delayed-app.ts --outfile "$RUNNER_TEMP/delayed-app.exe"
  step bun run build:engine
  step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$place/"
  [ "${CODEX_TIME:-}" = 1 ] && { step bun build --compile probe/tiny-server.mjs --outfile "$RUNNER_TEMP/tiny.exe"; step timeout 1500 bun probe/codex-time.ts "$HERE" "$(cygpath -w "$RUNNER_TEMP/tools")"; exit $red; }
  step bun probe/assistants.ts "$HERE" "$(cygpath -w "$RUNNER_TEMP/tools")" "$HERE\\probe\\model-stand-in.mjs"
elif [ "$mode" = codex ] || [ "$mode" = claude ]; then
  mkdir -p "$RUNNER_TEMP/tools" "$RUNNER_TEMP/fix" "$RUNNER_TEMP/shell"
  (cd "$RUNNER_TEMP/tools" && echo '{}' > package.json && bun add --ignore-scripts @openai/codex@0.179.0 @anthropic-ai/claude-code@2.1.333) || { echo "STEP RED: the assistants were not installed"; red=1; }
  tools="$(cygpath -w "$RUNNER_TEMP/tools")"; shell="$(cygpath -w "$RUNNER_TEMP/shell")"; fix="$(cygpath -w "$RUNNER_TEMP/fix")"
  step bun build --compile --windows-hide-console probe/delayed-app.ts --outfile "$RUNNER_TEMP/delayed-app.exe"
  step bun run build:engine; ended; step cp apps/engine/dist/ownmcp-engine.exe "$place/"
  step python probe/installed-app.py
  step bun run build:engine; step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/fix/"
  step python probe/shell-worker.py
  step bun run build:engine; step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/shell/"
  if [ "$mode" = codex ]; then
    step timeout 700 bun probe/survive.ts codex EXPLORER-WORKER "$HERE" "$shell" "$tools"
    step timeout 700 bun probe/survive.ts codex TODAY "$HERE" "$fix" "$tools"
  else
    step timeout 420 bun probe/survive.ts claude EXPLORER "$HERE" "$shell" "$tools"
    step timeout 420 bun probe/survive.ts claude TODAY "$HERE" "$fix" "$tools"
    git checkout -q apps/engine/src/launch.ts
    step timeout 400 bun probe/create.ts EXPLORER "$HERE"
    step timeout 500 bun probe/survive.ts plain TODAY "$HERE" "$fix"
    step timeout 500 bun probe/survive.ts plain EXPLORER "$HERE" "$shell"
  fi
elif [ "$mode" = limit ]; then
  mkdir -p "$RUNNER_TEMP/fix" "$RUNNER_TEMP/shell" "$RUNNER_TEMP/worker"; export PROBE_KEEP=1
  fix="$(cygpath -w "$RUNNER_TEMP/fix")"; shell="$(cygpath -w "$RUNNER_TEMP/shell")"; worker="$(cygpath -w "$RUNNER_TEMP/worker")"
  step bun build --compile --windows-hide-console probe/delayed-app.ts --outfile "$RUNNER_TEMP/delayed-app.exe"
  step bun run build:engine; ended; step cp apps/engine/dist/ownmcp-engine.exe "$place/"
  step python probe/installed-app.py
  step bun run build:engine; step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/fix/"
  cp packages/browser/windows.ts "$RUNNER_TEMP/windows-kept.ts"
  step python probe/shell-native.py
  step bun run build:engine; step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/shell/"
  cp "$RUNNER_TEMP/windows-kept.ts" packages/browser/windows.ts
  step python probe/shell-worker.py
  step bun run build:engine; step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/worker/"
  step timeout 400 bun probe/survive.ts plain EXPLORER-WORKER "$HERE" "$worker"
  step timeout 400 bun probe/survive.ts plain EXPLORER "$HERE" "$shell"
  step timeout 400 bun probe/survive.ts plain TODAY "$HERE" "$fix"
  step timeout 300 bun probe/late.ts "$HERE" "$fix"
  step timeout 200 bun probe/blocked.ts EXPLORER-WORKER "$HERE" "$worker"
  step timeout 200 bun probe/blocked.ts TODAY "$HERE" "$fix"
  step timeout 200 bun probe/blocked.ts EXPLORER "$HERE" "$shell"
elif [ "$mode" = start ]; then
  step bun probe/terminal.ts BEFORE
  step bun run build:engine
  step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$place/"
  step bun probe/terminal.ts AFTER
  step bun probe/bare.ts AFTER "$HERE"
  step bun probe/pipe.ts "$HERE" installed "$RUNNER_TEMP/kept" 2
  step bun probe/create.ts AFTER "$HERE"
  sed -i 's/system === "win32"/system !== system/; s/detached: true, stdin/detached: true, windowsHide: false, stdin/' apps/engine/src/launch.ts
  step bun probe/create.ts BEFORE "$HERE"
  git checkout -q apps/engine/src/launch.ts
  step bash probe/candidate.sh
  step bun run build:engine
  step cp apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$place/"
  step bun probe/bare.ts CONSOLE-CANDIDATE "$HERE"
else
  mkdir -p "$RUNNER_TEMP/codex" "$RUNNER_TEMP/fix" "$RUNNER_TEMP/shell"
  (cd "$RUNNER_TEMP/codex" && echo '{}' > package.json && bun add --ignore-scripts @openai/codex@0.179.0) || { echo "STEP RED: Codex was not installed"; red=1; }
  codex="$(cygpath -w "$RUNNER_TEMP/codex")"
  step bun probe/job.ts TODAY "$HERE" "$(cygpath -w "$place")" "$codex"
  step python probe/installed-app.py
  step bun run build:engine
  step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/fix/"
  step python probe/shell-start.py
  step bun run build:engine
  step cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe apps/engine/dist/ownmcp-stdio.exe "$RUNNER_TEMP/shell/"
  step bun probe/job.ts EXPLORER "$HERE" "$(cygpath -w "$RUNNER_TEMP/shell")" "$codex"
  step bun probe/job.ts FIX "$HERE" "$(cygpath -w "$RUNNER_TEMP/fix")" "$codex"
  git checkout -q apps/engine/src/launch.ts
  step bun probe/create.ts EXPLORER "$HERE"
fi
exit $red
