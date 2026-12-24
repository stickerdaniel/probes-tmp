e=0
bun run typecheck || e=1
bun run lint || e=1
bun run check:boundaries || e=1
exit $e
