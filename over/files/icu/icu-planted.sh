set -uo pipefail
bun packages/icu/build.ts fetch > /dev/null
sed -i 's|"-c", source, "-o"|"-c", path.join(root, source), "-o"|' packages/icu/build.ts
git diff --stat
if out=$(bun packages/icu/build.ts build --repeat 2>&1); then echo "PLANTED green: $(head -1 <<< "$out")"; exit 1; fi
echo "PLANTED red: $(grep -o 'the builds in .*' <<< "$out" | head -1)"
grep -q 'the builds in .* differ' <<< "$out"
