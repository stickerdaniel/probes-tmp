e=0
bun test --timeout 60000 ./apps/engine/src/engine.test.ts ./apps/engine/src/start.test.ts || e=1
bun run e2e:skeleton || e=1
exit $e
