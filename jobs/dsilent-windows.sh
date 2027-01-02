bash .github/chrome-stable.sh
e=0
echo "STEP unit"
time bun test --timeout 120000 ./packages/browser/authoring ./packages/browser/framing.test.ts ./packages/browser/supervisor.test.ts ./packages/mirror/capture.test.ts ./apps/engine/src/recorded-capture.test.ts ./fixtures/site ./scripts/letter-pairs.test.ts || e=1
echo "STEP e2e:executor"
time bun run e2e:executor || e=1
echo "STEP e2e:runner"
time bun run e2e:runner || e=1
exit $e
