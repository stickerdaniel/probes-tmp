e=0
bun test --timeout 120000 ./packages/browser/authoring || e=1
bun test --timeout 120000 ./packages/browser/test/recorder.ts || e=1
exit $e
