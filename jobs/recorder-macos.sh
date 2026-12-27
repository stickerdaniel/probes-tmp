e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/core/redact.test.ts ./packages/mirror/capture.test.ts ./apps/engine/src/recorded-capture.test.ts ./fixtures/site/routes.test.ts || e=1
bun test --timeout 120000 ./packages/browser/test/recorder.ts || e=1
for n in 1 2 3 4 5 6 7 8 9 10; do bun test --timeout 120000 ./packages/browser/test/recorder.ts -t "tab that the page opens|blocks a tab|empty tab|without a word|click with|middle button|go on, also" || e=1; done
exit $e
