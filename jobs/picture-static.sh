e=0
bun run typecheck || e=1; echo "typecheck $e"
bun run lint || e=1; echo "lint $e"
bun run check:boundaries || e=1; bun run check:api || e=1; echo "checks $e"
bun test --timeout 120000 ./packages/browser/authoring ./fixtures/site 2>&1 | grep -av "^(pass)" | tail -60
exit $e
