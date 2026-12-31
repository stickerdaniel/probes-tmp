bash .github/chrome-stable.sh
e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/mirror/capture.test.ts ./fixtures/site || e=1
bun run e2e:executor || e=1
echo "STEP before the repair"
git fetch -q --depth 1 https://github.com/ownmcp/ownmcp.git aa5ec81486a3127dc9bfefdaa66f82d07b35bccb && git checkout -q FETCH_HEAD -- packages/browser/authoring && bun test --timeout 60000 ./packages/browser/test/recorder.ts -t "holds no credential|navigation opens" || true
git checkout -q HEAD -- packages/browser/authoring
echo "STEP five more rounds"
for n in 1 2 3 4 5; do bun test --timeout 60000 ./packages/browser/test/recorder.ts -t "holds no credential|navigation opens" || e=1; done
exit $e
