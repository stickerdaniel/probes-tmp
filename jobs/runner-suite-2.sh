find ./api ./packages/core ./packages/actions ./packages/contracts ./packages/mirror ./packages/front ./packages/format ./packages/browser/proof.test.ts ./apps/engine -name node_modules -prune -o -type f \( -name '*.test.ts' -o -name '*.test.tsx' \) -print | LC_ALL=C sort > "$TEMP/every.txt"
awk -v part=2 'NR % 3 == part % 3' "$TEMP/every.txt" > "$TEMP/mine.txt"
echo "files: $(wc -l < "$TEMP/mine.txt") of $(wc -l < "$TEMP/every.txt")"
xargs bun test --timeout 120000 --parallel=4 < "$TEMP/mine.txt"
