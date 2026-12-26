sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb x11-utils xauth
(cd apps/desktop && bunx playwright install chromium --only-shell)
bash .github/chrome-stable.sh
run() { timeout -k 10 "$2" xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun run e2e:interface --workers=4 $1" > "$TEMP/run.txt" 2>&1; }
e=0
run activity.ts 240 || { tail -80 "$TEMP/run.txt"; e=1; }
grep -E "passed|failed" "$TEMP/run.txt"
plant() {
  sed -i "$3" "$2"
  if git diff --quiet; then echo "$1: planted nothing"; e=1; return; fi
  run activity.ts 240; s=$?
  git checkout -q -- apps
  echo "$1: exit $s, $(grep -oE '[0-9]+ failed' "$TEMP/run.txt" | head -1) red"
  [ $s != 0 ] && [ $s != 124 ] || { tail -40 "$TEMP/run.txt"; e=1; }
}
plant utc apps/desktop/src/effect/activity.ts 's/hour: "numeric", minute: "2-digit", numberingSystem,/timeZone: "UTC", &/'
plant latin apps/desktop/src/effect/activity.ts 's/minute: "2-digit", numberingSystem,/minute: "2-digit", numberingSystem: "latn",/'
plant device-time apps/desktop/src/effect/times.ts 's/const time = local.local.slice(11);/const time = new Date(DateTime.toEpochMillis(local.at)).toTimeString().slice(0, 5);/'
exit $e
