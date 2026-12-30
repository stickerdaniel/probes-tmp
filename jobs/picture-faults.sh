sudo apt-get install -y -q --no-install-recommends xvfb xauth fonts-dejavu-core fonts-liberation >/dev/null 2>&1
bash .github/chrome-stable.sh
set +e
nproc; google-chrome --version

git worktree add -q --detach "$RUNNER_TEMP/second" HEAD && (cd "$RUNNER_TEMP/second" && bun install --frozen-lockfile --ignore-scripts >/dev/null 2>&1)
for p in packages/sqlcipher/build packages/icu/build; do [ ! -d $p ] || cp -r $p "$RUNNER_TEMP/second/$p"; done
export MOST=5400
(cd "$RUNNER_TEMP/second" && python3 "$PROBE/heads/plant.py" 1 2) & w=$!
python3 "$PROBE/heads/plant.py" 0 2; one=$?; wait $w; two=$?
echo "VERDICT faults $one $two"; exit $((one + two))
