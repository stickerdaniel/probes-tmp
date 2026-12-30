sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
e=0
bun test --timeout 120000 ./packages/browser/framing.test.ts ./packages/browser/supervisor.test.ts ./packages/browser/authoring || e=1
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun run e2e:executor || e=1
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/installed.ts || e=1
exit $e
