bash .github/chrome-stable.sh
e=0
echo "STEP e2e:executor"
time bun run e2e:executor || e=1
echo "STEP e2e:runner"
time bun run e2e:runner || e=1
exit $e
