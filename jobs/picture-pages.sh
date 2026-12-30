sudo apt-get install -y -q --no-install-recommends xvfb xauth fonts-dejavu-core fonts-liberation >/dev/null 2>&1
bash .github/chrome-stable.sh

git worktree add -q ../base 23e8943a2 && (cd ../base && bun install --frozen-lockfile --ignore-scripts >/dev/null 2>&1)
probe() { local tree=$1 name=$2; shift 2; (cd "$PROBE/heads/review" && TREE=$tree timeout 400 xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun $name.ts "$@" 2>&1 | python3 "$PROBE/heads/brief.py" > "$OUT/$name$(echo "-$*" | tr ' /,' '---' | cut -c1-20).txt"); }
all() {
  export OUT=$RUNNER_TEMP/out-$1; mkdir -p "$OUT"; local t=$2
  for n in ink columns svg names nested ordinary scrolls marker rest frames places; do probe $t $n; done
  probe $t layout "" -1; probe $t more "" -1; probe $t pseudo; probe $t product 1 0/1
}

all base "$(cd ../base && pwd)" & all head "$PWD" & wait
export OUT=$RUNNER_TEMP/out-head; probe "$PWD" ink measure; cat "$OUT"/ink-measure.txt
python3 "$PROBE/heads/compare.py" "$RUNNER_TEMP/out-base" "$RUNNER_TEMP/out-head"
echo "== ink"; paste -d'\n' "$RUNNER_TEMP/out-base/ink-.txt" "$RUNNER_TEMP/out-head/ink-.txt"
for f in "$RUNNER_TEMP"/out-head/*.txt; do echo "$(basename $f) lines $(wc -l < $f) failed $(grep -ac "PROBE FAILED\|rror:" $f)"; done
grep -ah "PROBE FAILED\|rror:" "$RUNNER_TEMP"/out-head/*.txt | head
