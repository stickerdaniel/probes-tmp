git config user.name probe && git config user.email probe@example.invalid
MINE=$(git rev-parse HEAD)
for s in 151929149fdd3ee7c4e3fbedcd23c418f8f1cedb 55b826ca0184fa6e48c9b0787c3573b191b92950 7635058539c6af345522b194aaff5e8a2a1111b8 d8c2aad43a3a44c7c1b03d44779e7f18631a6920; do git fetch -q origin $s || exit 1; done
git checkout -q 151929149fdd3ee7c4e3fbedcd23c418f8f1cedb || exit 1
for s in 55b826ca0184fa6e48c9b0787c3573b191b92950 7635058539c6af345522b194aaff5e8a2a1111b8 d8c2aad43a3a44c7c1b03d44779e7f18631a6920; do git merge -q --no-edit $s || exit 1; done
export BASE=$(git rev-parse HEAD)
git merge -q --no-edit $MINE || exit 1
bun install --frozen-lockfile --ignore-scripts || exit 1
git log --oneline -5 | cat
set +e
bun run typecheck; t=$?
bun packages/actions/clients-document.ts; g=$?
bun scripts/action-schema.ts --base "$BASE"; w=$?
bun scripts/action-schema.ts --compare --base "$BASE"; a=$?
bun scripts/check-boundaries-api.ts --write-api-reports
git add -A && git diff --cached --stat; git diff --cached --quiet; x=$?; git reset -q
bun run lint; b=$?
bun run check:boundaries; c=$?
bun run check:api; d=$?
bun run --cwd apps/desktop check; e=$?
echo "typecheck $t document $g write $w compare $a generated $x lint $b boundaries $c api $d desktop $e"
exit $((t + g + w + a + x + b + c + d + e))
