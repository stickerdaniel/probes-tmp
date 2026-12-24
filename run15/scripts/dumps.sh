set -uo pipefail
cp /c/front/*.jsonl front/out/ 2>/dev/null || true
shopt -s nullglob
dumps=(/d/a/front-dumps/*.dmp)
echo "${#dumps[@]} dumps"
[ "${#dumps[@]}" = 0 ] && exit 0
cdb="/c/Program Files (x86)/Windows Kits/10/Debuggers/x64/cdb.exe"
if [ ! -x "$cdb" ]; then
  choco install windbg -y --no-progress | tail -5
  cdb=$(find "/c/Program Files (x86)/Windows Kits" -path '*x64/cdb.exe' 2>/dev/null | head -1)
fi
ls -la "$cdb" || exit 1
for dump in "${dumps[@]:0:30}"; do
  name=$(basename "$dump" .dmp)
  timeout 300 "$cdb" -z "$(cygpath -w "$dump")" -y 'srv*D:\a\front-symbols*https://msdl.microsoft.com/download/symbols' -c '.lines -d; ~0s; .echo ==MAIN; kn 80; .echo ==ALL; ~*kn 30; .echo ==MODULES; lm; q' > "front/out/$name.txt" 2>&1
  echo "== $name"; sed -n '/==MAIN/,/==ALL/p' "front/out/$name.txt" | head -60
done
exit 0
