e=0
bun test --timeout 60000 ./fixtures/site || e=1
bun test --timeout 60000 --rerun-each 20 ./fixtures/site/reading.test.ts ./fixtures/site/changing.test.ts ./fixtures/site/applying.test.ts || e=1
exit $e
