set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export HOME=$(mktemp -d)
work=$HOME/work; mkdir -p "$work"; cd "$work"
marker=MARK-$(cat /proc/sys/kernel/random/uuid)
bun=$(command -v bun)
"$bun" "$here/model.ts" 8911 "$HOME/model.log" & model=$!
trap 'kill $model' EXIT
until curl -fsS http://127.0.0.1:8911/v1/models >/dev/null 2>&1; do sleep 0.1; done
report() {
  code=$?
  echo "exit $code"; echo "== model"; cat "$HOME/model.log"; echo "== server"; cat "$HOME/server.log" 2>/dev/null || echo "never started"
  if grep -q "$marker" "$HOME/out.txt" && [ "$(grep -c '"tools/call"' "$HOME/server.log")" = 1 ]; then echo "READ once, marker came back"; else echo "NO READ"; return 1; fi
}
