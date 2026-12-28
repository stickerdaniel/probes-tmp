sudo apt-get install -y -q xvfb >/dev/null
bash .github/chrome-stable.sh
e=0
bun test --timeout 120000 ./packages/browser/authoring || e=1
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/recorder.ts || e=1
exit $e
