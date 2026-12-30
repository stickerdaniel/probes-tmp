e=0
bun test --timeout 120000 ./packages/browser/authoring ./fixtures/site || e=1
time bun test --timeout 120000 ./packages/browser/test/picture.ts || e=1
exit $e
