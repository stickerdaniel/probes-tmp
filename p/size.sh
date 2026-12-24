set -u; P=$PWD/../probe/p; mkdir -p ../out
for l in "$@"; do
  git reset -q --hard; git clean -fdq -e target -e node_modules
  [ $l = base ] || git apply $P/$l.patch || exit 1
  crates/sosie-web/scripts/build-wasm.sh target/sosie-web-pkg > /dev/null 2>&1
  node -e 'const z=require("zlib"),f=require("fs");const w=f.readFileSync("target/sosie-web-pkg/sosie_web_bg.wasm");console.log(process.argv[1],w.length,z.brotliCompressSync(w,{params:{[z.constants.BROTLI_PARAM_QUALITY]:11,[z.constants.BROTLI_PARAM_SIZE_HINT]:w.length}}).length)' $l | tee -a ../out/size.txt
done
