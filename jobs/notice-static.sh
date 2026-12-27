bun packages/actions/control-document.ts
set +e
bun run typecheck; t=$?
bun packages/actions/clients-document.ts; g=$?
bun scripts/action-schema.ts --base "$BASE"; w=$?
bun scripts/action-schema.ts --compare --base "$BASE"; a=$?
bun scripts/check-boundaries-api.ts --write-api-reports
git add -A && git diff --cached --stat; git diff --cached | head -400; git diff --cached --quiet; x=$?; git reset -q
bun run lint; b=$?
bun run check:boundaries; c=$?
bun run check:api; d=$?
bun run --cwd apps/desktop check; e=$?
echo "typecheck $t document $g write $w compare $a generated $x lint $b boundaries $c api $d desktop $e"
exit $((t + g + w + a + x + b + c + d + e))
