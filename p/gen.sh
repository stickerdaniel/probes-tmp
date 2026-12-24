set -u
O=$PWD/../out; mkdir -p $O; P=$PWD/../probe/p
for l in "$@"; do
  git reset -q --hard; git clean -fdq -e target -e node_modules
  [ $l = base ] || git apply $P/$l.patch || exit 1
  mkdir -p $O/$l
  cargo build --release --locked -p sosie-cli > $O/$l/build.log 2>&1 || { echo "== $l BUILD FAILED"; tail -30 $O/$l/build.log; continue; }
  git add -A
  B=$PWD/target/release/sosie
  node tools/gallery.mjs --write $B; node tools/slots.mjs --bless $B; node tools/trace-renders.mjs --bless $B; tools/check-examples.sh --write $B
  node tools/golden-stamp.mjs --check && node tools/check-docs.mjs || echo "== $l CHECK FAILED"
  git diff --binary > $O/$l/locks.patch
  cargo fmt --all --check || echo "== $l FMT"
  cargo clippy --workspace --all-targets --locked -- -D warnings > $O/$l/clippy.log 2>&1 || { echo "== $l CLIPPY"; tail -30 $O/$l/clippy.log; }
  cargo test --workspace --release --locked --no-fail-fast -- --nocapture > $O/$l/test.log 2>&1
  echo "== $l tests ok $(grep -c 'test result: ok' $O/$l/test.log) failed: $(grep -E '\.\.\. FAILED' $O/$l/test.log | sort -u | tr '\n' ' ')"
  cp $(find target -name review.json -not -path '*/goldens/*' | head -1) $O/$l/
  crates/sosie-web/scripts/build-wasm.sh target/sosie-web-pkg > /dev/null 2>&1
  node -e 'const z=require("zlib"),f=require("fs");const w=f.readFileSync("target/sosie-web-pkg/sosie_web_bg.wasm");console.log(w.length,z.brotliCompressSync(w,{params:{[z.constants.BROTLI_PARAM_QUALITY]:11,[z.constants.BROTLI_PARAM_SIZE_HINT]:w.length}}).length)' > $O/$l/size.txt; echo "== $l size $(cat $O/$l/size.txt)"
done
