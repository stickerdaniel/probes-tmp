sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
find . \( -name node_modules -o -name scratch -o -name .git \) -prune -o -type f \( -name '*.test.ts' -o -name '*.test.tsx' \) -print | LC_ALL=C sort > "$TEMP/every.txt"
awk -v part=3 'NR % 3 == part % 3' "$TEMP/every.txt" > "$TEMP/mine.txt"
echo "files: $(wc -l < "$TEMP/mine.txt") of $(wc -l < "$TEMP/every.txt")"
xargs bun test --timeout 60000 --parallel=4 < "$TEMP/mine.txt"
