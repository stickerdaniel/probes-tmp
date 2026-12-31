set -euo pipefail
bun packages/icu/build.ts fetch > /dev/null
bun packages/icu/build.ts build --repeat | tee out.txt | head -1 | sed 's/^/REAL /'
grep -o '"compiler":"[^"]*"' packages/icu/build/*/build-record.json || grep '"compiler"' packages/icu/build/*/build-record.json
