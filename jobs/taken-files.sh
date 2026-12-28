e=0
bun test --timeout 120000 ./packages/browser/authoring ./packages/browser/proof.test.ts ./packages/core ./packages/mirror/capture.test.ts ./packages/contracts ./fixtures/site ./apps/engine/src/recorded-capture.test.ts || e=1
SHARE=1/1 python3 -I "$PROBE/heads/taken.py" || e=1
exit $e
