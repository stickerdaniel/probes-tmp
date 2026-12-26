sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb x11-utils xauth
(cd apps/desktop && bunx playwright install chromium --only-shell)
bash .github/chrome-stable.sh
run() { timeout -k 10 "$2" xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun run e2e:interface --workers=4 $1" > "$TEMP/run.txt" 2>&1; }
run "" 780; s=$?
grep -vE "^ +✓" "$TEMP/run.txt" | tail -150
grep -E "✓.*activity" "$TEMP/run.txt"
exit $s
