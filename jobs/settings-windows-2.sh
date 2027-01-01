bash .github/chrome-stable.sh
e=0
echo "STEP bun run e2e:executor"
time bun run e2e:executor || e=1
exit $e
