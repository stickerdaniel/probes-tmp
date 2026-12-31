set -euo pipefail
bun packages/icu/build.ts fetch > /dev/null
bun packages/icu/build.ts build --repeat > out.txt
sed -n '1s/^/REAL /p' out.txt
grep '"compiler"' packages/icu/build/*-*/build-record.json
