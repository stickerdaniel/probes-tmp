set -u
PY=$(command -v python3 || command -v python)
cp "$PROBE/heads/deletion-run-windows.ts" apps/engine/test/probe-deletion.ts
"$PY" -I "$PROBE/heads/own-libraries.py" || exit 1
"$PY" -I "$PROBE/heads/plant.py" key-never-removed || exit 1
bun run build:engine > "$RUNNER_TEMP/build.txt" 2>&1 || { cat "$RUNNER_TEMP/build.txt"; exit 1; }
bun -e 'import { buildLaunchers } from "./apps/engine/build.ts"; console.log(await buildLaunchers())' || exit 1
D="$RUNNER_TEMP/installed"; mkdir -p "$D"
cp apps/engine/dist/ownmcp-engine.exe apps/engine/dist/ownmcp.exe "$D/"
cp packages/sqlcipher/build/*/sqlcipher.node "$D/ownmcp-sqlcipher.node"
cp packages/icu/build/*/ownmcp-icu.dll "$D/"
cp packages/icu/build/assets/icudt79l.dat "$D/"
INSTALLED=$(cygpath -w "$D") timeout 300 bun apps/engine/test/probe-deletion.ts | tee "$RUNNER_TEMP/rows.txt"
grep -q "^FAIL" "$RUNNER_TEMP/rows.txt"
