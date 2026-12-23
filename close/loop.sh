set -uo pipefail
burners=$1
tests=$2
for _ in $(seq "$burners"); do timeout 1500 yes > /dev/null & done
end=$(($(date +%s) + 1200)); round=0; red=0
all="$RUNNER_TEMP/all.log"; : > "$all"
while [ "$(date +%s)" -lt "$end" ]; do
  round=$((round + 1))
  timeout 400 bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "$tests" > "$RUNNER_TEMP/round.log" 2>&1 || { red=$((red + 1)); grep -aE 'PROBE|^\(fail' "$RUNNER_TEMP/round.log" | cut -c1-600; }
  grep -a 'PROBE.*destroyed' "$RUNNER_TEMP/round.log" >> "$all"
done
echo "== $burners burners: $red red of $round rounds"
python3 -I - "$all" <<'P'
import json, re, sys
seen = empty = failed = other = stale = 0
for line in open(sys.argv[1], encoding="utf-8", errors="replace"):
    found = re.search(r"destroyed (\{.*?\}) opened (\[.*?\]) pages after (\d+) ms (\{.*\})", line)
    if not found:
        continue
    seen += 1
    gone = json.loads(found[1]).get("targetId")
    answer = json.loads(found[4])
    if answer["_tag"] != "Success":
        failed += 1
    elif answer["success"] == []:
        empty += 1
    else:
        other += 1
        if gone in answer["success"]:
            stale += 1
            print("STALE", line.strip()[:500])
print(f"== questions {seen}, no page {empty}, pages left {other}, of these with the closed page {stale}, no answer {failed}")
P
pkill -x yes || true
