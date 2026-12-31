set -euo pipefail
bun packages/icu/build.ts fetch > /dev/null
bun packages/icu/build.ts build --repeat > out.txt
sed -n '1s/^/REAL /p' out.txt

built=$(sed -n '1s/.* //p' out.txt)
grep -F "librarySha256: \"$built\"" packages/mirror/selection.ts && echo "SELECTED $built"
