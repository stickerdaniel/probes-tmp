bash .github/chrome-stable.sh
e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/mirror/capture.test.ts ./fixtures/site || e=1
bun run e2e:executor || e=1
exit $e
