bash .github/chrome-stable.sh
e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/mirror/capture.test.ts ./fixtures/site || e=1
bun run e2e:executor || e=1
echo "STEP before the repair"
git fetch -q --depth 1 https://github.com/ownmcp/ownmcp.git aa5ec81486a3127dc9bfefdaa66f82d07b35bccb && git checkout -q FETCH_HEAD -- packages/browser/authoring && bun test --timeout 60000 ./packages/browser/test/recorder.ts -t "holds no credential|navigation opens" || true
exit $e
