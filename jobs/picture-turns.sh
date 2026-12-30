sudo apt-get install -y -q --no-install-recommends xvfb xauth fonts-dejavu-core fonts-liberation >/dev/null 2>&1
bash .github/chrome-stable.sh

git apply "$PROBE/heads/turn-switches.patch" && sed -i 's/lengthened(recorded().one, 20_000)/lengthened(recorded().one, Number(process.env["T"] ?? 20_000))/' packages/browser/authoring/areas.test.ts && git diff --stat
export SAY=1
say() { grep -a "FIRST\|AGAIN" | tr '\n' ' ' | sed "s/^/$1: /"; echo; }
for r in 1 2 3; do for n in "" 1; do
  for t in 5000 20000 40000; do T=$t NOPAUSE=$n bun test --timeout 60000 ./packages/browser/authoring/areas.test.ts -t "20,000" 2>&1 | say "areas T=$t nopause=$n"; done
  NOPAUSE=$n bun test --timeout 60000 ./packages/browser/authoring/pixels.test.ts -t "thread free" 2>&1 | say "pixels nopause=$n"
done; done
for r in 1 2; do for n in "" 1; do for p in 0 2000 5000 10000; do
  P=${p#0} NOPAUSE=$n xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/picture.ts -t "2,000 words" 2>&1 | say "page P=$p nopause=$n"
done; done; done
