e=0
bun test --timeout 60000 ./packages/contracts ./packages/format ./api || e=1
bun run typecheck || e=1
bun run lint || e=1
bun run check:api || e=1
bun run check:boundaries || e=1
exit $e
