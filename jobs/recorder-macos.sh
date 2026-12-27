e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/core/redact.test.ts ./packages/mirror/capture.test.ts ./apps/engine/src/recorded-capture.test.ts ./fixtures/site/routes.test.ts || e=1
bun test --timeout 120000 ./packages/browser/test/recorder.ts || e=1
exit $e
