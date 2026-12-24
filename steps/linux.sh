app=$1 here=$(dirname "$(realpath "$0")")
cp "$here/floor.html" "$app/dist-gate/floor.html"
cd "$app"
bunx vite preview --mode gate > /dev/null 2>&1 &
until curl -sf http://localhost:4173/floor.html > /dev/null; do sleep 0.3; done
bun "$here/run.ts" . linux
bun "$here/run.ts" . files
for page in floor page; do
  [ $page = floor ] && at=/floor.html || at=/accounts/linkedin-1
  echo "TABLE system engine, $page"
  timeout 320 xvfb-run -a -s "-screen 0 1280x900x24" /usr/bin/python3 "$here/gtk.py" "http://localhost:4173$at" "$here/ipc.js" "$here/page.js" "$here/$page.start.js" 2> "$here/gtk-$page.err" | bun "$here/run.ts" . read
  tail -3 "$here/gtk-$page.err"
done
kill %1
