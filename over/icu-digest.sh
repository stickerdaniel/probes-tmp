set -euo pipefail
here=$PWD; other=/d/a/ownmcp/ownmcp; short='C:\Users\RUNNER~1\AppData\Local\Temp'; long='D:\a\_temp'
bun packages/icu/build.ts fetch > /dev/null
cp -R packages/icu "$RUNNER_TEMP/lf"
git -c core.autocrlf=true worktree add --detach "$RUNNER_TEMP/tree" HEAD > /dev/null 2>&1
cp -R "$RUNNER_TEMP/tree/packages/icu" "$RUNNER_TEMP/crlf"; cp -Rn "$RUNNER_TEMP/lf/." "$RUNNER_TEMP/crlf/" || true
for f in source-manifest.json build.ts; do echo "carriage returns in $f: lf $(tr -cd '\r' < "$RUNNER_TEMP/lf/$f" | wc -c), crlf $(tr -cd '\r' < "$RUNNER_TEMP/crlf/$f" | wc -c)"; done
one() { # name folder endings temp cc
  rm -rf "$2/packages/icu"; mkdir -p "$2/packages"; cp -R "$RUNNER_TEMP/$3" "$2/packages/icu"
  if out=$(cd "$2" && TEMP=$4 TMP=$4 bun packages/icu/build.ts build 2>&1); then echo "DIGEST $1 $(grep -o '"sha256":"[0-9a-f]*"' <<< "$out" | head -1)"; else echo "DIGEST $1 failed: $(tail -2 <<< "$out" | cut -c1-300)"; fi
}
one "folder=probes endings=lf   temp=D" "$here" lf "$long"
one "folder=ownmcp endings=lf   temp=D" $other lf "$long"
one "folder=probes endings=lf   temp=C" "$here" lf "$short"
one "folder=probes endings=crlf temp=D" "$here" crlf "$long"
one "folder=ownmcp endings=crlf temp=C" $other crlf "$short"
one "folder=short  endings=lf   temp=C" /d/x lf "$short"
