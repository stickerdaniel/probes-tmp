e=0
bun test --timeout 60000 ./fixtures/site || e=1
bun test --timeout 60000 --rerun-each 10 ./fixtures/site/reading.test.ts ./fixtures/site/changing.test.ts || e=1
exit $e
