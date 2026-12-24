sudo apt-get update -qq; sudo apt-get install -y -qq --no-install-recommends gnome-keyring libsecret-1-0 dbus-bin dbus-daemon libglib2.0-bin >/dev/null
cp "$PROBE/heads/deletion-run.ts" apps/engine/test/probe-deletion.ts
sudo mkdir -p /usr/lib/ownmcp
sudo cp packages/sqlcipher/build/*/sqlcipher.node /usr/lib/ownmcp/ownmcp-sqlcipher.node
sudo cp packages/icu/build/*/libownmcp-icu.so /usr/lib/ownmcp/libownmcp-icu.so
sudo cp packages/icu/build/assets/icudt79l.dat /usr/lib/ownmcp/
built() { python3 -I "$PROBE/heads/own-libraries.py" || exit 1; bun run build:engine > "$TEMP/build.txt" 2>&1 || { cat "$TEMP/build.txt"; exit 1; }; bun -e 'import { buildLaunchers } from "./apps/engine/build.ts"; console.log(await buildLaunchers())'; sudo cp apps/engine/dist/ownmcp-engine apps/engine/dist/ownmcp /usr/bin/; }
rows() { timeout 600 dbus-run-session -- bun apps/engine/test/probe-deletion.ts; echo "ended with $?"; }
python3 -I "$PROBE/heads/plant.py" no-retry-after-a-start || exit 1; built; echo "### no-retry-after-a-start"; rows | tee "$TEMP/red.txt"; grep "^FAIL" "$TEMP/red.txt" > /dev/null
