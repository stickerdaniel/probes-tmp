d="$(mktemp -d)/icu-data"
for f in "$d/icudt79l/brkitr" "$d/brkitr"; do mkdir -p "$f"; printf 'not break rules' > "$f/char.brk"; done
code='const s = new Intl.Segmenter(undefined, { granularity: "grapheme" }); console.log("segments", Array.from(s.segment("ae")).length)'
sw_vers 2>/dev/null || uname -a
bun --version
bun -e 'console.log(JSON.stringify(process.versions))'
echo "SHARD plain"; bun -e "$code"; echo "SHARD plain exit $?"
echo "SHARD decoy"; ICU_DATA="$d" ICU_DATA_DIR="$d" bun -e "$code"; echo "SHARD decoy exit $?"
echo "$code" > "$RUNNER_TEMP/s.ts"; bun build --compile "$RUNNER_TEMP/s.ts" --outfile "$RUNNER_TEMP/s"
echo "SHARD compiled decoy"; ICU_DATA="$d" ICU_DATA_DIR="$d" "$RUNNER_TEMP/s"; echo "SHARD compiled decoy exit $?"
exit 0
