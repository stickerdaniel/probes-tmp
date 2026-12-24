P=$GITHUB_WORKSPACE/probe/sign-in; export CARGO_TARGET_DIR=$RUNNER_TEMP/target
F="--locked -p ownmcp --features custom-protocol,webview-probe"
built() { bun run --cwd apps/desktop build > "$RUNNER_TEMP/build.log" 2>&1 && env -u CARGO_TARGET_DIR bun run build:engine >> "$RUNNER_TEMP/build.log" 2>&1 || { tail -20 "$RUNNER_TEMP/build.log"; exit 1; }; touch apps/desktop/src-tauri/src/main.rs apps/desktop/src-tauri/build.rs; }
rounds() { n=$1; name=$2; (cd apps/desktop && cargo test $F --test grants --no-run 2>&1 | tail -2); for i in $(seq 1 "$n"); do (cd apps/desktop && cargo test $F --test grants -- --nocapture) > "$RUNNER_TEMP/round.log" 2>&1; c=$?; echo "SEEN $(date -u +%T) $name round $i: exit $c, $(grep -oE 'finished in [0-9.]+s' "$RUNNER_TEMP/round.log")"; grep -E '^SEEN shown|^test .* (ok|FAILED)$|panicked' "$RUNNER_TEMP/round.log" | sort -u | cut -c1-260; [ $c = 0 ] || grep -E '"(entered (links|phases|device_name|shown)|shown|admitted|retired|released|window)' "$RUNNER_TEMP/round.log" | cut -c1-200; done; }
own() { git rev-parse HEAD; python3 -I "$P/order.py" log; built; rounds "$1" "$2"; }
git config user.email probe@example.invalid; git config user.name probe
cp apps/desktop/src-tauri/src/probe.js "$RUNNER_TEMP/new-probe.js"
git fetch -q origin 9141cd74279358ec876f69c29c75f0b064bab399 113ac2b86b659a0ea3a61bcd3d489e23e906a832
HEAD_NOW=$(git rev-parse HEAD)
git checkout -q 9141cd74279358ec876f69c29c75f0b064bab399 && own 5 "base"
git checkout -q -f 113ac2b86b659a0ea3a61bcd3d489e23e906a832 && own 5 "with the sign-in"
python3 -I "$P/order.py" late && built && rounds 2 "old script, the app listens 2 s later"
cp "$RUNNER_TEMP/new-probe.js" apps/desktop/src-tauri/src/probe.js && touch apps/desktop/src-tauri/src/main.rs && rounds 3 "new script, the app listens 2 s later"
git checkout -q -f "$HEAD_NOW" && own 5 "new script"
git checkout -q -f "$HEAD_NOW"; built
cd apps/desktop
one() { "$@" > "$RUNNER_TEMP/one.log" 2>&1; c=$?; echo "SEEN $* : exit $c"; grep -E '^test ' "$RUNNER_TEMP/one.log"; [ $c = 0 ] || tail -60 "$RUNNER_TEMP/one.log"; }
one cargo test $F --test links --test sidebar
swift ../../.github/small-display.swift; one cargo test $F --test launch -- --nocapture; swift ../../.github/largest-display.swift
one cargo test $F --test titlebar -- --nocapture
one cargo test $F --test pause -- --nocapture
bun run build:gate > /dev/null 2>&1; TAURI_CONFIG='{"build":{"frontendDist":"../dist-gate"}}' OWNMCP_GATE_SHOTS=$RUNNER_TEMP/gate-shots one cargo test $F --test gate -- --nocapture
true
