#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); job=${1:?static or faults}; part=${2:-0}
work=$(mktemp -d "$HOME/server-probe.XXXXXX"); trap 'rm -rf "$work"' EXIT
export RUNNER_TEMP="$work/temp" TMPDIR="$work/temp" CI=true; mkdir -p "$RUNNER_TEMP" "$work/bun"
curl -fsSL --retry 3 -o "$work/bun/bun-linux-x64.zip" https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-linux-x64.zip
curl -fsSL --retry 3 -o "$work/bun/sums" https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/SHASUMS256.txt
(cd "$work/bun" && grep ' bun-linux-x64.zip$' sums | sha256sum --check --strict && python3 -m zipfile -e bun-linux-x64.zip . && chmod +x bun-linux-x64/bun && ln -s bun bun-linux-x64/bunx)
export PATH="$work/bun/bun-linux-x64:$PATH"
git init -q "$work/repo"; cd "$work/repo"
git fetch -q --depth 1 https://github.com/ownmcp/ownmcp.git 649f6aa8ca403533b4b5b424a2c873430a1adeb8; git checkout -q FETCH_HEAD
test "$(git rev-parse HEAD)" = 649f6aa8ca403533b4b5b424a2c873430a1adeb8; bun install --frozen-lockfile --ignore-scripts >/dev/null
if [ "$job" = faults ]; then PART=$part python3 "$here/faults.py" "$here/faults.json"; echo "GREEN 649f6aa8 faults $part"; exit; fi
red=0
step() { echo "== $1"; shift; "$@" || { red=1; echo "RED: $*"; }; }
step toolchain bun scripts/rust-toolchain.ts
step typecheck bun run typecheck
step eslint bun --bun eslint scripts
step tests bun run test scripts/
curl -fsSL --retry 3 -o "$work/lock" https://github.com/github/gh-actions-lock/releases/download/v0.5.1/linux-amd64
echo "94009f287cfcc046ff371824824c203a8a44c981ca2dac344052744897c29c3a  $work/lock" | sha256sum --check --strict; chmod +x "$work/lock"
step lock env GH_TOKEN="$(gh auth token)" "$work/lock" --no-narrow --verify
if [ $red = 0 ]; then echo "GREEN 649f6aa8 static"; else echo "RED 649f6aa8 static"; exit 1; fi
