bash .github/chrome-stable.sh
e=0
time bun run e2e:browser || e=1
bun test --timeout 120000 ./packages/browser/supervisor.test.ts || e=1
exit $e
