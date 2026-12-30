sudo apt-get install -y -q --no-install-recommends xvfb xauth fonts-dejavu-core fonts-liberation >/dev/null 2>&1
bash .github/chrome-stable.sh
set +e
nproc; google-chrome --version
git fetch -q origin 23e8943a29c70a9fdc03c817dc3cbbbd80af5995 && git worktree add -q --detach "$RUNNER_TEMP/base" 23e8943a29c70a9fdc03c817dc3cbbbd80af5995 && (cd "$RUNNER_TEMP/base" && bun install --frozen-lockfile --ignore-scripts >/dev/null 2>&1); echo "base tree $?"
probe() { local tree=$1 name=$2 key; shift 2; key=$(echo "$*" | tr ' /,' '---' | cut -c1-20); (cd "$PROBE/heads/review" && TREE=$tree timeout 500 xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun $name.ts "$@" 2>&1 | python3 "$PROBE/heads/brief.py" > "$OUT/$name$key.txt"); }
all() {
  export OUT="$RUNNER_TEMP/out-$1"; mkdir -p "$OUT"; local t=$2 n
  for n in ink columns svg names nested ordinary scrolls marker rest frames places boxes; do probe "$t" $n; done
  probe "$t" layout "" -1; probe "$t" more "" -1; probe "$t" pseudo; probe "$t" product 1 0/1; probe "$t" product 2 0/1
  probe "$t" roles 0; probe "$t" roles 1
}

all base "$RUNNER_TEMP/base" & all head "$PWD" & wait
echo "== pages before and after"
python3 "$PROBE/heads/compare.py" "$RUNNER_TEMP/out-base" "$RUNNER_TEMP/out-head"
echo "== letters, before"; cat "$RUNNER_TEMP/out-base/ink.txt"; echo "== letters, after"; cat "$RUNNER_TEMP/out-head/ink.txt"
echo "== edges that Chrome measures"; export OUT="$RUNNER_TEMP/out-edges"; mkdir -p "$OUT"; probe "$PWD" ink measure; cat "$OUT"/inkmeasure.txt
echo "== files"; for f in "$RUNNER_TEMP"/out-base/*.txt "$RUNNER_TEMP"/out-head/*.txt; do echo "$(basename $(dirname $f)) $(basename $f) lines $(wc -l < $f) failed $(grep -ac "PROBE FAILED\|rror:" $f)"; done
grep -ah "PROBE FAILED\|rror:" "$RUNNER_TEMP"/out-base/*.txt "$RUNNER_TEMP"/out-head/*.txt | sort | uniq -c | head -30
echo "== roles"; tail -qn 3 "$RUNNER_TEMP"/out-head/roles*.txt
