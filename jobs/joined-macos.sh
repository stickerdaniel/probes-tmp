e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/browser/proof.test.ts ./packages/core ./packages/mirror/capture.test.ts ./packages/contracts ./fixtures/site ./apps/engine/src/recorded-capture.test.ts || e=1
bun run e2e:executor || e=1
exit $e
