(cd apps/desktop && bunx playwright install chromium --only-shell)
bash .github/chrome-stable.sh
run() { xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun run e2e:interface --workers=4 $1"; }
e=0
run "" || e=1
plant() {
  sed -i "$3" "$2"
  if git diff --quiet; then echo "$1: planted nothing"; e=1; return; fi
  run activity.ts > "$TEMP/$1.txt" 2>&1; s=$?
  git checkout -q -- apps
  echo "$1: exit $s, $(grep -oE '[0-9]+ failed' "$TEMP/$1.txt" | head -1) red"
  [ $s != 0 ] || e=1
}
plant utc apps/desktop/src/effect/activity.ts 's/hour: "numeric", minute: "2-digit", numberingSystem,/timeZone: "UTC", &/'
plant latin apps/desktop/src/effect/activity.ts 's/minute: "2-digit", numberingSystem,/minute: "2-digit", numberingSystem: "latn",/'
plant device-time apps/desktop/src/effect/times.ts 's/const time = local.local.slice(11);/const time = new Date(DateTime.toEpochMillis(local.at)).toTimeString().slice(0, 5);/'
exit $e
