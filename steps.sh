failed=0
step() { echo "::group::$*"; "$@"; local code=$?; echo "::endgroup::"; echo "RESULT $code $*"; [ $code = 0 ] || failed=1; }
if [ "$RUNNER_OS" = Linux ]; then step bun run typecheck; step bun run check:desktop; step bun run lint; step bun run check:boundaries; step bun run check:api; step bun scripts/action-schema.ts --compare; fi
step bun test --timeout 60000 packages/actions packages/contracts packages/format/schema.test.ts apps/engine/src apps/engine/test apps/desktop/src/effect/catalog.test.ts api
step bun run e2e:connect-client
[ "$RUNNER_OS" = Windows ] || step bun run e2e:agent-setup
exit $failed
