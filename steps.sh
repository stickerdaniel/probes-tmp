failed=0
step() { echo "::group::$*"; "$@"; local code=$?; echo "::endgroup::"; echo "RESULT $code $*"; [ $code = 0 ] || failed=1; }
case "$1" in
  checks)
    step bun run typecheck
    step bun run check:desktop
    step bun run lint
    step bun run check:boundaries
    step bun run check:api
    step bun scripts/action-schema.ts --compare
    ;;
  engine)
    step bun test --timeout 60000 apps/engine/src/clients apps/engine/src/client-connect.test.ts apps/engine/src/client-setup.test.ts packages/actions
    step bun run e2e:connect-client
    ;;
  shell)
    if [ "$RUNNER_OS" = Linux ]; then sudo apt-get update -qq && sudo apt-get install -y -qq libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev xvfb dbus dbus-tests at-spi2-core x11-utils xauth; fi
    bun run --cwd apps/desktop build
    cd apps/desktop
    [ "$RUNNER_OS" = Linux ] && step cargo fmt --all --check
    step cargo clippy --locked -p ownmcp --all-targets
    step cargo test --locked -p ownmcp --bin ownmcp
    if [ "$RUNNER_OS" = macOS ]; then
      sed -i.bak 's/std::fs::symlink_metadata(&file)/std::fs::metadata(\&file)/' src-tauri/src/claude.rs
      cargo test --locked -p ownmcp --bin ownmcp claude; echo "PLANTED LINK FAULT exit $?"
      mv src-tauri/src/claude.rs.bak src-tauri/src/claude.rs && touch src-tauri/src/claude.rs && git diff --stat
    fi
    (cd ../.. && step bun run build:engine)
    export WEBKIT_DISABLE_DMABUF_RENDERER=1
    grants="cargo test --locked -p ownmcp --features custom-protocol,webview-probe --test grants"
    if [ "$RUNNER_OS" = Linux ]; then step dbus-run-session -- xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" $grants; else step $grants; fi
    ;;
  units)
    step bun test --timeout 60000 packages/actions packages/contracts packages/format/schema.test.ts apps/engine/src apps/desktop/src scripts api
    step bun run e2e:connect-client
    ;;
  connect-*)
    browser=${1#connect-}
    cd apps/desktop
    step bunx playwright install --with-deps "$browser"
    step bun run e2e --workers=4 --project="$browser" --project="$browser-macos" assistant rereads views gate
    ;;
  interface)
    (cd apps/desktop && bunx playwright install chromium --only-shell)
    if [ "$RUNNER_OS" != Linux ]; then step bun run e2e:interface --workers=4; exit $failed; fi
    command -v openbox >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb xauth x11-utils xdotool)
    bash .github/chrome-stable.sh
    step xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun run e2e:interface --workers=4"
    ;;
  command)
    step bun run e2e:command
    step bun run e2e:agent-setup
    step bun test --timeout 60000 ./apps/engine/src/clients/bundle.test.ts ./apps/engine/src/installation-check.test.ts
    ;;
  planted-command)
    sed -i.bak 's/mcp_config: { command, args } }/mcp_config: { command: `${command}-gone`, args } }/' apps/engine/src/clients/bundle.ts
    git diff --stat
    bun run e2e:command > ../planted.log 2>&1; echo "PLANTED COMMAND FAULT exit $?"; grep -cE '^PASS' ../planted.log; grep -E '^FAIL' ../planted.log | cut -c1-400
    ;;
  faults)
    REPO=$PWD bash "$PWD/../probe/faults.sh"; [ $? = 0 ] || failed=1
    git status --short
    ;;
  fixture)
    bash .github/chrome-stable.sh
    step bun run e2e:fixture
    ;;
  faults-unit)
    step python3 ../probe/faults.py unit
    ;;
  msix-entry)
    step bun test --timeout 60000 ./apps/engine/src/client-connect.test.ts ./apps/engine/src/client-setup.test.ts ./apps/engine/src/clients
    step python3 ../probe/faults.py unit --only=msix-beside-ours-is-not-told,msix-is-not-read,msix-unreadable-is-not-told,msix-another-program-counts,msix-a-mark-at-the-start-stops-it,msix-a-comment-stops-it,only-the-first-place-is-read,an-unreadable-place-hides-the-readable-one,the-settings-hide-the-extension,a-closed-profile-hides-the-open-one,an-unsure-place-beside-ours-is-not-told,a-failed-write-says-install-it,a-half-file-stays-after-a-disconnect
    ;;
  faults-windows)
    step python3 ../probe/faults.py unit --only=only-the-first-place-is-read,an-unreadable-place-hides-the-readable-one,the-settings-hide-the-extension,a-bad-checksum
    ;;
  faults-ui-*)
    (cd apps/desktop && bunx playwright install --with-deps chromium)
    step python3 ../probe/faults.py ui "${1#faults-ui-}/3"
    ;;
  pictures-*)
    label=${1#pictures-}
    if [ "$label" = before ]; then git checkout -q "$(cat ../probe/old)" && bun install --frozen-lockfile --ignore-scripts; fi
    git log -1 --format="PICTURES $label %H tree %T"
    mkdir -p ../shots
    cd apps/desktop
    bunx playwright install --with-deps chromium
    bun run build:gate && (bun run preview:gate > /tmp/preview.log 2>&1 &)
    until curl -sf http://localhost:4173 >/dev/null; do sleep 0.5; done
    step bun ../../../probe/shots.ts . "$label" ../../../shots
    ls -la ../../../shots
    ;;
  old-failure)
    cd apps/desktop
    step bunx playwright install --with-deps webkit chromium
    git checkout -q HEAD~1 -- src/lib/current.ts
    bunx playwright test --project=webkit --project=chromium rereads -g "in the same moment"; echo "RED WITHOUT THE FIX exit $?"
    git checkout -q HEAD -- src/lib/current.ts
    git status --short
    step bunx playwright test --project=webkit --project=chromium --workers=4 --repeat-each=10 rereads -g "in the same moment"
    step bunx playwright test --project=webkit --project=chromium --workers=4 rereads views storage accounts
    cd ../..
    step bun run check:desktop
    step bun run typecheck
    step bun run lint
    ;;
  steady-*)
    browser=${1#steady-}
    (cd apps/desktop && step bunx playwright install --with-deps "$browser")
    file=apps/desktop/e2e/assistant-connect.e2e.ts
    cp $file ../new.ts
    git show "$(cat ../probe/old)":$file > $file && python3 ../probe/slow-open.py
    (cd apps/desktop && bunx playwright test --project="$browser" assistant-connect -g "fits a window of 390"); echo "OLD TEST, SLOW DIALOG exit $?"
    cp ../new.ts $file && python3 ../probe/slow-open.py
    (cd apps/desktop && bunx playwright test --project="$browser" assistant-connect -g "fits a window of 390"); echo "NEW TEST, SLOW DIALOG exit $?"
    git checkout -q -- $file
    cd apps/desktop
    step bunx playwright test --project="$browser" --workers=4 --repeat-each=10 assistant-connect -g "fits a window of 390|never says that this one opened|takes no answer in the first second"
    ;;
  assistants-real)
    command -v openbox >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb xauth x11-utils xdotool)
    (cd apps/desktop && bunx playwright install chromium --only-shell)
    bash .github/chrome-stable.sh
    step xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun run e2e:interface --workers=4 cases/assistants"
    ;;
  faults-changed)
    (cd apps/desktop && bunx playwright install --with-deps chromium)
    step python3 ../probe/faults.py ui --only=u43-a-held-tab-stops,u43-a-held-enter-presses-again
    ;;
  faults-real)
    command -v openbox >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb xauth x11-utils xdotool)
    (cd apps/desktop && bunx playwright install chromium --only-shell)
    bash .github/chrome-stable.sh
    step python3 ../probe/faults.py real
    ;;
  webkit|chromium)
    cd apps/desktop
    if [ "$1" = webkit ]; then sudo apt-get update -qq; fi
    step bunx playwright install --with-deps "$1"
    step bun run e2e --workers=4 --project="$1" --project="$1-macos"
    ;;
esac
exit $failed
