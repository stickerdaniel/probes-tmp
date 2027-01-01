kind=$1; rounds=$2
sed -i.bak 's/keepalive: false, //' apps/engine/test/bridge/harness.ts
echo "HARNESS: $(grep -c 'keepalive: false' apps/engine/test/bridge/harness.ts) times keepalive false"
export FETCH_LOG="$PWD/fetch-log.txt" BUN_OPTIONS="--preload=$(pwd -W 2>/dev/null || pwd)/fetch-log.ts"
bun -e 'fetch("http://127.0.0.1:9/probe", { method: "POST" }).catch(() => 0)'
echo "LOGGER: $(cat fetch-log.txt)"; : > fetch-log.txt
red=0
for round in $(seq 1 "$rounds"); do
  : > fetch-log.txt
  if [ "$kind" = command ]; then bun scripts/bridge-conformance.ts > one.txt 2>&1; else bun test --timeout 60000 --parallel=4 scripts/bridge-conformance.test.ts > one.txt 2>&1; fi
  code=$?
  if grep -q PlatformUnavailable one.txt || [ $code != 0 ]; then
    red=$((red + 1)); echo "ROUND $round: exit $code"; grep -E '^(\+ +"|)FAIL|PlatformUnavailable|^\(fail\)' one.txt | cut -c1-300 | sort | uniq -c | head -12
    sed 's/request [0-9]* of/request N of/' fetch-log.txt | grep -v '/renew\|/send\|/edit\|/delete' | sort | uniq -c | sort -rn | head -12
  fi
done
echo "KEPT $kind: $rounds rounds, $red red"
