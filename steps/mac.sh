app=$1 here=$(cd "$(dirname "$0")" && pwd)
cp "$here/floor.html" "$app/dist-gate/floor.html"
cd "$app"
bunx vite preview --mode gate > /dev/null 2>&1 &
until curl -sf http://localhost:4173/floor.html > /dev/null; do sleep 0.3; done
bun "$here/run.ts" . mac
bun "$here/run.ts" . files
swiftc -O -o "$here/mac" "$here/mac.swift" || echo "TABLE the Swift program did not build"
for page in floor page; do
  [ $page = floor ] && at=/floor.html || at=/accounts/linkedin-1
  echo "TABLE system engine, $page"
  "$here/mac" "http://localhost:4173$at" "$here/ipc.js" "$here/page.js" "$here/$page.start.js" 2> "$here/mac-$page.err" | bun "$here/run.ts" . read
  tail -3 "$here/mac-$page.err"
done
kill %1
