set -euo pipefail
root=$PWD; triple=$(cd apps/desktop && rustc -vV | sed -n 's/^host: //p')
suffix=; kind=deb; library=libownmcp-icu.so
overlay='{"bundle":{"linux":{"deb":{"files":{"/usr/lib/ownmcp/ownmcp-sqlcipher.node":"native/ownmcp-sqlcipher.node","/usr/lib/ownmcp/libownmcp-icu.so":"native/libownmcp-icu.so","/usr/lib/ownmcp/icudt79l.dat":"native/icudt79l.dat","/usr/bin/ownmcp":"native/ownmcp","/usr/bin/ownmcp-stdio":"native/ownmcp-stdio"}}}}}'
if [ "$RUNNER_OS" = Windows ]; then
  suffix=.exe; kind=nsis; library=ownmcp-icu.dll
  overlay='{"bundle":{"resources":{"native/ownmcp-sqlcipher.node":"ownmcp-sqlcipher.node","native/ownmcp-icu.dll":"ownmcp-icu.dll","native/icudt79l.dat":"icudt79l.dat","native/ownmcp.exe":"ownmcp.exe","native/ownmcp-stdio.exe":"ownmcp-stdio.exe"}}}'
  NSIS_PATH=$(bun scripts/release/nsis.ts install "$RUNNER_TEMP"); export NSIS_PATH
fi
sign=(--no-sign); key=()
if [ "$RUNNER_OS" = macOS ]; then
  kind=dmg; library=libownmcp-icu.dylib
  overlay='{"bundle":{"macOS":{"files":{"Frameworks/ownmcp-sqlcipher.node":"native/ownmcp-sqlcipher.node","Frameworks/libownmcp-icu.dylib":"native/libownmcp-icu.dylib","Resources/icudt79l.dat":"native/icudt79l.dat","MacOS/ownmcp":"native/ownmcp","MacOS/ownmcp-stdio":"native/ownmcp-stdio"}}}}'
  (cd apps/desktop && bun run tauri signer generate --ci -p '' -w "$RUNNER_TEMP/throwaway.key" > /dev/null)
  sign=(); key=(env "TAURI_SIGNING_PRIVATE_KEY=$RUNNER_TEMP/throwaway.key")
fi
echo "$overlay" > "$RUNNER_TEMP/native.json"
inside=()
if [ "$RUNNER_OS" = Linux ]; then
  bun -e 'const steps = Bun.YAML.parse(await Bun.file(".github/workflows/release.yml").text()).jobs.package_linux.steps; const step = steps.find(({ name }) => name?.startsWith("Start the Debian 13 build container")); await Bun.write(process.argv[1], `export IMAGE=${step.env.IMAGE}\n${step.run}`);' "$RUNNER_TEMP/image.sh"
  TRIPLE=$triple bash -eo pipefail "$RUNNER_TEMP/image.sh" > "$RUNNER_TEMP/image.log" 2>&1 || { tail -40 "$RUNNER_TEMP/image.log"; exit 1; }
  tail -2 "$RUNNER_TEMP/image.log"; inside=("$RUNNER_TEMP/in-image")
  "${inside[@]}" bun packages/sqlcipher/build.ts build
fi
if [ "$RUNNER_OS" = Windows ]; then
  mkdir -p /d/a/ownmcp/ownmcp/packages && cp -R packages/icu /d/a/ownmcp/ownmcp/packages/icu
  (cd /d/a/ownmcp/ownmcp && export TEMP='C:\Users\RUNNER~1\AppData\Local\Temp' TMP='C:\Users\RUNNER~1\AppData\Local\Temp' && bun packages/icu/build.ts build)
  cp -R /d/a/ownmcp/ownmcp/packages/icu/build/. packages/icu/build/
else ${inside[@]+"${inside[@]}"} bun packages/icu/build.ts build; fi
bun packages/mirror/selection.ts check packages/sqlcipher/build/*/build-record.json
bun packages/mirror/selection.ts check-unicode packages/icu/build/*-*/build-record.json
(cd apps/desktop && bun run tauri icon src-tauri/icons/macos/app-icon.png --output "$RUNNER_TEMP/macos-icons" > /dev/null && cp "$RUNNER_TEMP/macos-icons/icon.icns" src-tauri/icons/macos/icon.icns)
bun scripts/release/test-registry.ts "$RUNNER_TEMP/registry"
bundles=$kind; [ $kind = dmg ] && bundles="app dmg"
bun run build:engine
tauri=apps/desktop/src-tauri; mkdir -p $tauri/native $tauri/binaries
cp packages/sqlcipher/build/*/sqlcipher.node $tauri/native/ownmcp-sqlcipher.node
cp packages/icu/build/*-*/"$library" "$tauri/native/$library"
cp packages/icu/build/assets/icudt79l.dat $tauri/native/icudt79l.dat
for launcher in ownmcp ownmcp-stdio; do cp "apps/engine/dist/$launcher$suffix" "$tauri/native/$launcher$suffix"; done
(cd "$RUNNER_TEMP" && mkdir -p before && cd before && npm init -y > /dev/null && npm install --no-audit --no-fund bun@1.4.5 > /dev/null)
before=$(ls "$RUNNER_TEMP"/before/node_modules/bun/bin/bun.exe)
"$before" --version
build() {
  "$2" -e 'const { compiled, engineEntry, engineOutfile, productionFlags } = await import(process.argv[1]); await compiled(engineEntry, engineOutfile, [...productionFlags.filter((flag) => flag !== "--trim"), ...process.argv.slice(2)]);' "$root/apps/engine/build.ts" "${@:3}"
  cp "apps/engine/dist/ownmcp-engine$suffix" "$tauri/binaries/ownmcp-engine-$triple$suffix"
  rm -rf apps/desktop/target/release/bundle
  (cd apps/desktop && ${key[@]+"${key[@]}"} ${inside[@]+"${inside[@]}"} bun run tauri build --ci ${sign[@]+"${sign[@]}"} --config src-tauri/tauri.release.json --config "$RUNNER_TEMP/native.json" --bundles $bundles --features fixture-root -- --locked > "$RUNNER_TEMP/tauri.log" 2>&1) || { tail -40 "$RUNNER_TEMP/tauri.log"; exit 1; }
  package=$(ls apps/desktop/target/release/bundle/$kind/* | grep -E '\.(deb|exe|dmg)$')
  engine=$(wc -c < "apps/engine/dist/ownmcp-engine$suffix")
  if [ $kind = deb ]; then installed=$(dpkg-deb -c "$package" | awk '$1 !~ /^[dl]/ {s += $3} END {print s}')
  elif [ $kind = dmg ]; then installed=$(find apps/desktop/target/release/bundle/macos/*.app -type f -exec stat -f %z {} + | awk '{s += $1} END {print s}')
  else mkdir -p "$RUNNER_TEMP/open-$1" && 7z x -y -o"$RUNNER_TEMP/open-$1" "$package" > /dev/null && installed=$(find "$RUNNER_TEMP/open-$1" -type f -not -path '*PLUGINSDIR*' -printf '%s\n' | awk '{s += $1} END {print s}'); fi
  echo "SIZE $RUNNER_OS $1 engine=$engine download=$(wc -c < "$package") installed=$installed"
}
for variant in "$@"; do
  case $variant in
    1.4.5) build 1.4.5 "$before" ;;
    1.5.0) build 1.5.0 "$(command -v bun)" ;;
    1.5.0-trim) build 1.5.0-trim "$(command -v bun)" --trim ;;
  esac
done
