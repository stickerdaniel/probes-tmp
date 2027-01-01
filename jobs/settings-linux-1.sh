sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
e=0
echo "STEP bun test --timeout 120000 ./packages/browser/test/settings.ts"
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/settings.ts || e=1
echo "STEP bun test --timeout 120000 ./packages/browser/test/runner.ts"
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/runner.ts || e=1
echo "STEP bun test --timeout 120000 packages/browser/"
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 packages/browser/ || e=1
exit $e
