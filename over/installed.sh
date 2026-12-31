set -uo pipefail
bundle=apps/desktop/target/release/bundle; red=0; bus=; screen=
if [ "$RUNNER_OS" = Linux ]; then
  bus="dbus-run-session --"; screen="dbus-run-session -- xvfb-run -a"
  bun scripts/apt-get.ts install --no-install-recommends xdg-utils libglib2.0-bin desktop-file-utils
  bun scripts/apt-get.ts download --no-install-recommends "$PWD"/$bundle/deb/*.deb
  bun scripts/apt-get.ts install --no-install-recommends gnome-keyring libsecret-1-0
fi
check() { name=$1; shift; if timeout 1500 "$@" > "$RUNNER_TEMP/$name.log" 2>&1; then echo "INSTALLED $name: GREEN"; tail -3 "$RUNNER_TEMP/$name.log"; else echo "INSTALLED $name: RED"; tail -80 "$RUNNER_TEMP/$name.log"; red=1; fi; }
check store bun apps/engine/test/installed-store.ts positive $bundle packages/sqlcipher/build/*/build-record.json "$RUNNER_TEMP/cross-open"
check mirror bun apps/engine/test/installed-store.ts mirror $bundle packages/sqlcipher/build/*/build-record.json
check unicode bun apps/engine/test/installed-unicode.ts positive $bundle packages/icu/test packages/icu/build/*-*/build-record.json
check search bun apps/engine/test/installed-search.ts $bundle packages/mirror/test/search-corpus.json packages/icu/build/*-*/build-record.json
check lifecycle $bus bun apps/engine/test/installed-lifecycle.ts $bundle
check http $bus bun apps/engine/test/installed-http.ts $bundle
check package $screen bun run e2e:installed $bundle
check command $screen bun run e2e:command $bundle
if [ "$RUNNER_OS" = macOS ]; then check quit bun apps/engine/test/installed-quit.ts $bundle; fi
exit $red
