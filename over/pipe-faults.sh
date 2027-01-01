T="bun test --timeout 60000 ./apps/engine/src/uncaught.test.ts -t"
N="a failure to make the pipe"
bad=0
plant() {
  name=$1 file=$2 old=$3 new=$4
  OLD="$old" NEW="$new" FILE="$file" bun -e 'const f=process.env.FILE,o=process.env.OLD,s=await Bun.file(f).text(); if(s.split(o).length!==2){console.log("does not fit");process.exit(9)} await Bun.write(f,s.replace(o,()=>process.env.NEW))' || { echo "FAULT $name: DOES NOT FIT"; bad=1; return; }
  $T "$N" > out.txt 2>&1; code=$?
  git checkout -q -- "$file"
  echo "FAULT $name: exit $code"
  grep -E "^\((pass|fail)\)|^[-+] |error:" out.txt | cut -c1-220 | head -30
  grep -q "^(fail)" out.txt || bad=1
}
$T "$N" > out.txt 2>&1; code=$?
echo "CONTROL without a fault: exit $code"
grep -E "^\((pass|fail)\)" out.txt | cut -c1-220
[ $code = 0 ] || bad=1
plant "the engine ends without waiting for the running write" apps/engine/src/daemon.ts "const settled = Effect.all([FiberSet.awaitEmpty(admitted), routed?.quiet ?? Effect.void, writesSettled], { discard: true });" "const settled = Effect.void;"
plant "the engine stops at once after the failed pipe" apps/engine/src/windows/pipe.ts "await Bun.sleep(lastCallWindow);" "await Bun.sleep(0);"
plant "the failure counts after a normal stop too" apps/engine/src/windows/pipe.ts "        if (stopped) return;
        throw said" "        throw said"
plant "the failure comes one connection too early" apps/engine/test/uncaught-engine.ts "connectionsOfAnAssistant - 1" "0"
exit $bad
