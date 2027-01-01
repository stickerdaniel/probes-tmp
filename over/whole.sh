tests="scripts/bridge-conformance apps/engine/test/bridge packages/bridge-sdk"
red=0
for round in $(seq "${1:-3}"); do
  (while true; do netstat -an -p tcp 2>/dev/null | grep -c TIME_WAIT; sleep 2; done) > "ports-$round.txt" & sampler=$!
  : > fetch.txt
  bun test --preload ./fetch-codes.ts --timeout 60000 --parallel=4 $tests > "out-$round.txt" 2>&1; code=$?
  kill $sampler
  [ $code = 0 ] || red=$((red + 1))
  echo "ROUND $round: exit $code, $(grep -E '^ *[0-9]+ (pass|fail)$' "out-$round.txt" | tr '\n' ' ') most waiting $(sort -n "ports-$round.txt" | tail -1)"
  grep -E '^FETCH ' "out-$round.txt" | sort | uniq -c | sort -rn | head -6
  grep -E 'Is port 0 in use' "out-$round.txt" | sort | uniq -c | head -2
  [ $code = 0 ] || { grep -E '^\(fail\)' "out-$round.txt" | sort -u; grep -E '^\+ .*FAIL|PlatformUnavailable' "out-$round.txt" | cut -c1-300 | sort -u | head -20; }
done
bun run test:bridge-conformance || red=$((red + 1))
echo "WHOLE: $red red"; test $red = 0
