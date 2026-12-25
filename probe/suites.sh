#!/usr/bin/env bash
set -uo pipefail
failed=0
step() { local name=$1; shift; echo "::group::$name"; "$@"; local code=$?; echo "::endgroup::"; echo "SUITE $name: exit $code"; [ $code = 0 ] || failed=1; }
for name in "$@"; do
  case $name in
    lint) step lint bun run lint ;;
    checks) step typecheck bun run typecheck; step boundaries bun run check:boundaries; if [ "$RUNNER_OS" = macOS ]; then step unit bun run test --parallel=3; else step unit bun run test; fi ;;
    rust) (cd apps/engine/launcher && cargo fmt --check && cargo clippy --locked --all-targets); echo "SUITE rust: exit $?" ;;
    *) step "$name" bun run "$name" ;;
  esac
done
exit $failed
