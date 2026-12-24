cp "$PROBE/heads/review-probe.test.ts" apps/engine/src/review-probe.test.ts
bun test --timeout 60000 ./apps/engine/src/review-probe.test.ts ./apps/engine/src/account-delete.test.ts
