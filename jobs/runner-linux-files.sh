sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
e=0
bun test --timeout 60000 ./packages/browser/display.test.ts || e=1
bun test --timeout 120000 ./packages/browser/authoring ./packages/browser/proof.test.ts ./packages/core ./packages/mirror/capture.test.ts ./packages/contracts ./fixtures/site ./apps/engine/src/recorded-capture.test.ts || e=1
exit $e
