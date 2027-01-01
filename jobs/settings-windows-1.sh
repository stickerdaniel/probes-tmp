bash .github/chrome-stable.sh
e=0
echo "STEP bun test --timeout 120000 ./packages/browser/test/settings.ts"
time bun test --timeout 120000 ./packages/browser/test/settings.ts || e=1
echo "STEP bun test --timeout 120000 ./packages/browser/test/runner.ts"
time bun test --timeout 120000 ./packages/browser/test/runner.ts || e=1
echo "STEP bun test --timeout 120000 packages/browser/"
time bun test --timeout 120000 packages/browser/ || e=1
exit $e
