e=0
bun run typecheck || e=1
bun run lint || e=1
bun run check:boundaries || e=1
bun test --timeout 60000 ./apps/engine/src/mirror-start.test.ts || e=1
exit $e
