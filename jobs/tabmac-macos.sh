cp "$PROBE/heads/tabmac.ts" packages/browser/test/tabmac.ts
bun test --timeout 120000 ./packages/browser/test/tabmac.ts
