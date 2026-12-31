bash .github/chrome-stable.sh
e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/browser/framing.test.ts ./packages/browser/supervisor.test.ts ./packages/mirror/capture.test.ts ./fixtures/site ./scripts/letter-pairs.test.ts || e=1
bun run e2e:executor || e=1
exit $e
