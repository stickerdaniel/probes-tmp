D=$PWD/ownmcp/apps/desktop; F=$PWD/focus; cd "$D"
cp "$F/focus-probe.e2e.ts" e2e/
bunx playwright test focus-probe --project=webkit --project=chromium --workers=2 2>&1 | grep -E "^FOCUS|passed|failed|Error" || true
git -C ../.. show HEAD~1:apps/desktop/e2e/sign-in.e2e.ts > e2e/sign-in-old.e2e.ts
bunx playwright test sign-in-old --project=webkit --workers=2 --repeat-each=3 -g "keeps its row until the person removes it" 2>&1 | grep -E "passed|failed|Received|Expected|Error" | sort | uniq -c || true
rm e2e/sign-in-old.e2e.ts e2e/focus-probe.e2e.ts
swiftc -o /tmp/probe "$F/probe.swift"
bun -e 'const { bundled } = await import(process.cwd() + "/e2e/fixture.ts"); await Bun.write("/tmp/ipc.js", await bundled(new URL("file://" + process.cwd() + "/e2e/ipc.ts")))'
ls -la dist-gate/index.html /tmp/ipc.js
bun run preview:gate > /tmp/preview.log 2>&1 & 
until curl -fs http://localhost:4173/ > /dev/null; do sleep 0.3; done
for how in press focus-press focus-return mouse; do
  echo "== WKWebView $how"
  /tmp/probe host http://localhost:4173/accounts /tmp/ipc.js "$F/page.js" > /tmp/host.log 2>&1 & h=$!
  for i in $(seq 80); do grep -qE "READY|FAILED" /tmp/host.log && break; sleep 0.5; done
  /tmp/probe drive $h $how || true
  sleep 5; cat /tmp/host.log; kill $h || true; wait $h 2>/dev/null || true
done
kill %1 2>/dev/null || true
