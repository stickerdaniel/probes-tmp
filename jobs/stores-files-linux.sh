e=0
bun run typecheck || e=1
bun run lint || e=1
bun test --timeout 120000 ./packages/mirror/store.test.ts ./packages/mirror/credential.test.ts ./apps/engine/src/missing-store.test.ts ./apps/engine/src/account-registry.test.ts ./apps/engine/src/full-disk.test.ts ./apps/engine/src/connect.test.ts ./apps/engine/src/account-delete.test.ts ./apps/engine/test/stores.test.ts ./packages/actions/reports.test.ts ./packages/contracts/errors.test.ts || e=1
exit $e
