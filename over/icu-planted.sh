set -uo pipefail
bun packages/icu/build.ts fetch > /dev/null
sed -i 's|"-c", source, "-o"|"-c", path.join(root, source), "-o"|' packages/icu/build.ts
git diff --stat
bun packages/icu/build.ts build --repeat > out.txt 2>&1; code=$?
echo "PLANTED exit $code: $(grep -E '^error: ' out.txt)"
[ $code -ne 0 ] && grep -qE '^error: the builds in D:.* and .* differ: [0-9a-f]{64} [0-9a-f]{64}' out.txt
