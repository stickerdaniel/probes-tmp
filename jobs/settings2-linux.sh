sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
e=0
time xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash .github/with-openbox.sh bun run e2e:browser || e=1
bun test --timeout 120000 ./packages/browser/supervisor.test.ts || e=1
exit $e
