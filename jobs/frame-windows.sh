e=0
bun test --timeout 120000 ./packages/browser/framing.test.ts ./packages/browser/supervisor.test.ts ./packages/browser/authoring || e=1
bun run e2e:executor || e=1
bun test --timeout 120000 ./packages/browser/test/installed.ts || e=1
exit $e
