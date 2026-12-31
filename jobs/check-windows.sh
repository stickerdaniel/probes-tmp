e=0
echo "STEP bun run check:lint"
time ( bun run check:lint ) || e=1
echo "STEP bun run check:desktop"
time ( bun run check:desktop ) || e=1
echo "STEP bun run check:platform"
time ( bun run check:platform ) || e=1
echo "STEP bun run e2e:skeleton"
time ( bun run e2e:skeleton ) || e=1
echo "STEP bun run e2e:front"
time ( bun run e2e:front ) || e=1
echo "STEP bun run e2e:local-boundary"
time ( bun run e2e:local-boundary ) || e=1
echo "STEP bun run e2e:development"
time ( bun run e2e:development ) || e=1
echo "STEP cd apps/engine/launcher && cargo fmt --check && cargo clippy --locked --all-targets"
time ( cd apps/engine/launcher && cargo fmt --check && cargo clippy --locked --all-targets ) || e=1
echo "STEP bun run e2e:command"
time ( bun run e2e:command ) || e=1
echo "STEP bun run e2e:connect-client"
time ( bun run e2e:connect-client ) || e=1
echo "STEP bun run e2e:agent-setup"
time ( bun run e2e:agent-setup ) || e=1
echo "STEP bash .github/chrome-stable.sh"
time ( bash .github/chrome-stable.sh ) || e=1
echo "STEP bun run e2e:runner"
time ( bun run e2e:runner ) || e=1
exit $e
