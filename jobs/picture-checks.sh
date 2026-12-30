sudo apt-get install -y -q --no-install-recommends xvfb xauth fonts-dejavu-core fonts-liberation >/dev/null 2>&1
bash .github/chrome-stable.sh
set +e
nproc; google-chrome --version

e=0
echo "== static"
bun run typecheck; t=$?; bun run lint; l=$?; bun run check:boundaries; b=$?; bun run check:api; a=$?
echo "VERDICT typecheck $t lint $l boundaries $b api $a"; [ $((t + l + b + a)) = 0 ] || e=1
echo "== unit"
bun test --timeout 120000 ./packages/browser/authoring ./packages/browser/proof.test.ts ./fixtures/site > "$RUNNER_TEMP/unit.txt" 2>&1; u=$?; grep -av "^(pass)" "$RUNNER_TEMP/unit.txt" | tail -80; echo "VERDICT unit $u"; [ $u = 0 ] || e=1
echo "== the whole Chrome file in one run"
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/picture.ts > "$RUNNER_TEMP/chrome.txt" 2>&1; c=$?
grep -a "^(fail)\|^ *[0-9]* pass$\|^ *[0-9]* fail$\|^error: expect\|^Ran \|holds the thread\|underlined far below" "$RUNNER_TEMP/chrome.txt"; grep -a '^[+-] *"verdict"\|^Received\|^Expected' "$RUNNER_TEMP/chrome.txt" | cut -c1-400 | head -80; echo "VERDICT chrome $c"; [ $c = 0 ] || e=1
echo "== other Chrome files of the executor"
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/recorder.ts ./packages/browser/test/runner.ts > "$RUNNER_TEMP/other.txt" 2>&1; o=$?; grep -a "^(fail)\|^ *[0-9]* pass$\|^ *[0-9]* fail$" "$RUNNER_TEMP/other.txt"; echo "VERDICT recorder and runner $o"; [ $o = 0 ] || e=1
echo "== turns of the thread"
python3 "$PROBE/heads/switches.py" || exit 1
say() { grep -a "^TURN" | sed "s/^/$1: /"; }
areas() { bun test --timeout 60000 ./packages/browser/authoring/areas.test.ts -t "holds the thread" 2>&1 | say "areas $1"; }
pixels() { bun test --timeout 60000 ./packages/browser/authoring/pixels.test.ts -t "holds the thread" 2>&1 | say "pixels $1"; }
page() { xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/picture.ts -t "5,000 lines" 2>&1 | say "page $1"; }
for r in 1 2 3; do
  areas "as it is"; pixels "as it is"; page "as it is"
  NOPAUSE=1 areas "without the pause"; NOPAUSE=1 pixels "without the pause"; NOPAUSE=1 page "without the pause"
  BLOCK=1 areas "with a block of 100 ms"; BLOCK=1 pixels "with a block of 100 ms"; BLOCK=1 page "with a block of 100 ms"
done
for r in 1 2; do for n in 0 1; do export NOPAUSE=$n
  COLD=1 areas "cold, without pause $n"
  for t in 5000 10000 40000; do TEXTS=$t areas "$t texts, without pause $n"; done
  for p in 0 1000 2000 10000; do LINES_ASKED=$p page "$p lines, without pause $n"; done
done; done
exit $e
