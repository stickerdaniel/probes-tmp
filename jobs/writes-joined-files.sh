git config user.name probe && git config user.email probe@example.invalid
MINE=$(git rev-parse HEAD)
for s in 151929149fdd3ee7c4e3fbedcd23c418f8f1cedb 55b826ca0184fa6e48c9b0787c3573b191b92950 7635058539c6af345522b194aaff5e8a2a1111b8 d8c2aad43a3a44c7c1b03d44779e7f18631a6920; do git fetch -q origin $s || exit 1; done
git checkout -q 151929149fdd3ee7c4e3fbedcd23c418f8f1cedb || exit 1
for s in 55b826ca0184fa6e48c9b0787c3573b191b92950 7635058539c6af345522b194aaff5e8a2a1111b8 d8c2aad43a3a44c7c1b03d44779e7f18631a6920; do git merge -q --no-edit $s || exit 1; done
export BASE=$(git rev-parse HEAD)
git merge -q --no-edit $MINE || exit 1
bun install --frozen-lockfile --ignore-scripts || exit 1
git log --oneline -5 | cat
bun test --timeout 120000 ./packages/core/journal.test.ts ./packages/core/attempt.test.ts ./packages/actions ./packages/contracts ./api ./apps/engine/src/account-delete.test.ts ./apps/engine/src/account-disconnect.test.ts ./apps/engine/src/account-without-recipe.test.ts ./apps/engine/src/device-activity.test.ts ./apps/engine/src/faces.test.ts ./apps/engine/src/full-disk.test.ts ./apps/engine/src/grant-actions.test.ts ./apps/engine/src/missing-store.test.ts ./apps/engine/src/rpc.test.ts ./apps/engine/test/authority.test.ts ./apps/engine/test/stores.test.ts
