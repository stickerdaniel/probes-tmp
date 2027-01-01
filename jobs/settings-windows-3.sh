bash .github/chrome-stable.sh
e=0
echo "STEP bun run e2e:browser"
time bun run e2e:browser || e=1
echo "STEP bun run e2e:connect-client"
time bun run e2e:connect-client || e=1
exit $e
