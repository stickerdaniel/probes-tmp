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
  git checkout -q -- apps packages
  echo "$1: exit $s, $(grep -oE '[0-9]+ failed' "$TEMP/run.txt" | head -1) red"
  [ $s != 0 ] && [ $s != 124 ] || { tail -40 "$TEMP/run.txt"; e=1; }
}
plant the-engine-restores-an-old-change packages/core/limit-store.ts '/const restore = /,/const \[pair\]/{s/if (tokenOf(stamp, request, before.revision) !== request.expectedRevision) return yield\* conflict();//;s/source === undefined || source.after !== before.revision/source === undefined/}'
plant the-page-names-no-change apps/desktop/src/effect/activity-restore.ts 's/reverses: change };/reverses: "" };/'
plant active-times-send-nothing apps/desktop/src/effect/activity-restore.ts 's/return rule === null ? Effect.void :/return rule !== null ? Effect.void :/'
plant the-wrong-rule apps/desktop/src/effect/activity-restore.ts 's/ruleId: rule });/ruleId: change });/'
exit $e
