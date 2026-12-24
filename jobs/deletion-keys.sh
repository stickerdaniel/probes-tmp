sudo apt-get update -qq; sudo apt-get install -y -qq --no-install-recommends gnome-keyring libsecret-1-0 dbus-bin dbus-daemon libglib2.0-bin >/dev/null
cp "$PROBE/heads/deletion-run.ts" apps/engine/test/probe-deletion.ts
sudo mkdir -p /usr/lib/ownmcp
sudo cp packages/sqlcipher/build/*/sqlcipher.node /usr/lib/ownmcp/ownmcp-sqlcipher.node
sudo cp packages/icu/build/*/libownmcp-icu.so /usr/lib/ownmcp/libownmcp-icu.so
sudo cp packages/icu/build/assets/icudt79l.dat /usr/lib/ownmcp/
built() { bun run build:engine > "$TEMP/build.txt" 2>&1 || { cat "$TEMP/build.txt"; exit 1; }; bun -e 'import { buildLaunchers } from "./apps/engine/build.ts"; console.log(await buildLaunchers())'; sudo cp apps/engine/dist/ownmcp-engine apps/engine/dist/ownmcp /usr/bin/; }
rows() { timeout 600 dbus-run-session -- bun apps/engine/test/probe-deletion.ts; echo "ended with $?"; }
built; echo "### green"; rows | tee "$TEMP/green.txt"
fault() { git checkout -q -- packages apps; python3 -I "$PROBE/heads/plant.py" "$1" || exit 1; built; echo "### $1"; rows | tee "$TEMP/fault-$1.txt"; }
for f in key-stays-unsaid key-never-removed no-retry-after-a-start; do fault $f; done
grep -q "fail: 0, open: 0" "$TEMP/green.txt" && grep -c "^FAIL" "$TEMP"/fault-*.txt
