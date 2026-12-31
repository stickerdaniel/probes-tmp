name=$1; rounds=$2
tests="scripts/bridge-conformance-control.test.ts scripts/bridge-conformance-time.test.ts scripts/bridge-conformance-files.test.ts scripts/bridge-conformance-connect.test.ts scripts/bridge-conformance-lookup.test.ts scripts/bridge-conformance-session.test.ts scripts/bridge-conformance-end.test.ts apps/engine/test/bridge packages/bridge-sdk"
if [ "$name" = kept ]; then sed -i.bak 's/keepalive: false, //' apps/engine/test/bridge/harness.ts; else git checkout -q -- apps/engine/test/bridge/harness.ts; fi
echo "HARNESS $name: $(grep -c 'keepalive: false' apps/engine/test/bridge/harness.ts) times keepalive false"
for round in $(seq 1 "$rounds"); do
  (while true; do netstat -an -p tcp 2>/dev/null | awk '/TIME_WAIT/ {w++} /ESTAB/ {e++} /CLOSE_WAIT|FIN_WAIT/ {c++} END {print w+0, e+0, c+0}'; sleep 1; done) > "ports-$name-$round.txt" & sampler=$!
  bun test --preload ./fetch-codes.ts --timeout 60000 --parallel=4 $tests > "out-$name-$round.txt" 2>&1; code=$?
  kill $sampler
  echo "ROUND $name $round: exit $code, $(grep -cE '^\(fail\)' "out-$name-$round.txt") fail lines, most waiting $(sort -n "ports-$name-$round.txt" | tail -1) (time_wait established closing)"
  grep -E '^FETCH ' "out-$name-$round.txt" | sort | uniq -c | sort -rn | head -8
  grep -E 'Is port 0 in use|EADDR|ENOBUFS' "out-$name-$round.txt" | sort | uniq -c | sort -rn | head -5
done
