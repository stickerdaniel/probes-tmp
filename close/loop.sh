set -uo pipefail
burners=$1
for _ in $(seq "$burners"); do timeout 3300 yes > /dev/null & done
end=$(($(date +%s) + 2700)); round=0; red=0
while [ "$(date +%s)" -lt "$end" ]; do
  round=$((round + 1))
  if ! timeout 200 bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "ends it as personClosed" > "$RUNNER_TEMP/round.log" 2>&1; then
    red=$((red + 1)); echo "== round $round red, load $(cut -d' ' -f1 /proc/loadavg)"; grep -aE 'PROBE|^\(|error|Expected|Received|^[+-] ' "$RUNNER_TEMP/round.log" | cut -c1-600
  elif [ "$round" -le 2 ]; then
    echo "== round $round green, load $(cut -d' ' -f1 /proc/loadavg)"; grep -aE 'PROBE|^\(pass' "$RUNNER_TEMP/round.log" | cut -c1-600
  fi
done
echo "== $burners burners: $red red of $round rounds"
pkill -x yes || true
