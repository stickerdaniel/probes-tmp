set -euo pipefail
bun packages/icu/build.ts fetch > /dev/null
bun packages/icu/build.ts build --repeat > out.txt
sed -n '1s/^/REAL /p' out.txt

bun packages/mirror/selection.ts check-unicode packages/icu/build/*-*/build-record.json
