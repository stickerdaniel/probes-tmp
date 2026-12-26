failed=0
step() { echo "::group::$*"; "$@"; local code=$?; echo "::endgroup::"; echo "RESULT $code $*"; [ $code = 0 ] || failed=1; }
case "$1" in
  checks)
    sh ../probe/gen.sh "$(cat ../probe/base)"
    echo "GENERATED DIFFERENCES"; git diff --stat; echo "END"; [ -z "$(git status --porcelain)" ] || failed=1
    step bun run typecheck
    step bun run check:desktop
    step bun run lint
    step bun run check:boundaries
    step bun run check:api
    step bun scripts/action-schema.ts --compare
    ;;
  tests)
    step bun test --timeout 60000 packages/actions apps/desktop/src
    step bun test --timeout 60000 apps/engine/src/clients apps/engine/src/client-connect.test.ts apps/engine/src/client-setup.test.ts
    step bun run e2e:connect-client
    sed -i 's/client === "grok-build" ?/client === "grok-terminal" ?/' packages/actions/reports.ts; git diff --stat
    bun test packages/actions/reports.test.ts; echo "PLANTED FAULT exit $?"
    ;;
  command)
    step bun run e2e:command
    ;;
esac
exit $failed
