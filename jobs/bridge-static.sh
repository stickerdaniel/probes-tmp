set +e
bun run typecheck; t=$?
bun run lint; b=$?
bun run check:boundaries; c=$?
bun scripts/check-boundaries-api.ts --write-api-reports; w=$?
git status --short
git ls-files -om --exclude-standard scripts/fixtures packages | tar czf "$TEMP/reports.tgz" -T - ; echo "### reports"; base64 -w 150 "$TEMP/reports.tgz"; echo "### end"; sleep 2
bun test --timeout 120000 ./scripts/required.test.ts ./scripts/check-boundaries.test.ts ./scripts/member-jobs.test.ts ./scripts/mac-requests.test.ts ./scripts/guardrails-verify.test.ts ./packages/bridge-sdk; s=$?
sed -i '1i import "../../apps/engine/src/engine.ts";\nimport "@ownmcp/bridge-sdk/connect";' packages/core/dispatcher.ts
echo "### planted"; bun run check:boundaries; p=$?
git checkout -q -- packages/core
echo "typecheck $t lint $b boundaries $c reports $w tests $s planted $p"
exit $((t + b + c + w + s + (p == 0)))
