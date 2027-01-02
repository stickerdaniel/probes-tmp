bash .github/chrome-stable.sh
e=0
echo "STEP unit"
time bun test --timeout 120000 ./packages/browser/authoring ./packages/contracts ./api ./packages/mirror/capture.test.ts ./apps/engine/src/recorded-capture.test.ts || e=1
echo "STEP e2e:executor"
time bun run e2e:executor || e=1
echo "STEP e2e:runner"
time bun run e2e:runner || e=1
exit $e
