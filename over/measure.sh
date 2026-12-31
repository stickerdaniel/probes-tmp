set -euo pipefail
command -v timeout > /dev/null || timeout() { shift; "$@"; }
suffix=; [ "$RUNNER_OS" = Windows ] && suffix=.exe
out=$RUNNER_TEMP/engines; mkdir -p "$out"; here=$PWD
native() { if [ "$RUNNER_OS" = Windows ]; then cygpath -m "$1"; else echo "$1"; fi; }
out=$(native "$out")
(cd "$RUNNER_TEMP" && mkdir -p before && cd before && [ -d node_modules/bun ] || { cd "$RUNNER_TEMP/before" && npm init -y > /dev/null && npm install --no-audit --no-fund bun@1.4.5 > /dev/null; })
before=$(ls "$RUNNER_TEMP"/before/node_modules/bun/bin/bun.exe)
make() { "$2" -e 'const { compiled, engineEntry, productionFlags } = await import(process.argv[1]); await compiled(engineEntry, process.argv[2], [...productionFlags.filter((flag) => flag !== "--trim"), ...process.argv.slice(3)]);' "$(native "$here/apps/engine/build.ts")" "$out/$1$suffix" "${@:3}"; }
make 1.4.5 "$before"; make 1.5.0 bun; make 1.5.0-trim bun --trim
wc -c "$out"/*
bun start-memory.ts 9 "1.4.5=$out/1.4.5$suffix" "1.5.0=$out/1.5.0$suffix" "1.5.0-trim=$out/1.5.0-trim$suffix"
for variant in 1.4.5 1.5.0 1.5.0-trim; do for probe in reach reach2; do
  REACH_OUT="$out/$probe-$variant.json" BUN_OPTIONS="--preload $(native "$here")/$probe.cjs" timeout 100 "$out/$variant$suffix" --help > "$RUNNER_TEMP/probe.log" 2>&1 || { echo "REACH $variant $probe ended with $?"; tail -5 "$RUNNER_TEMP/probe.log"; }
done; done
bun -e '
const [folder] = process.argv.slice(1); const names = ["1.4.5", "1.5.0", "1.5.0-trim"];
for (const probe of ["reach", "reach2"]) {
  const told = await Promise.all(names.map((name) => Bun.file(`${folder}/${probe}-${name}.json`).json().catch(() => ({}))));
  for (const key of new Set(told.flatMap(Object.keys))) {
    const answers = told.map((one) => one[key] ?? "no answer");
    if (new Set(answers).size === 1) console.log(`REACH same ${key}: ${answers[0]}`); else names.forEach((name, at) => console.log(`REACH DIFFERS ${key} | ${name}: ${answers[at]}`));
  }
}' "$out"
