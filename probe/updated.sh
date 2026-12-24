set -u
sources=$1
app="$HOME/Applications/OwnMCP.app"
failed=0
row() { if [ "$2" = "$3" ]; then echo "PASS $1: $2"; else echo "FAIL $1: $2, expected $3"; failed=1; fi; }
row "the updated app is the next version" "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" "$DRILL_NEXT"
codesign --verify --strict --deep "$app"; row "the signature is valid after the update" $? 0
grep -qx 'This line came with the update.' "$app/Contents/Resources/guides/local.txt"; row "local.txt is the one of the update" $? 0
for file in "$sources"/*.md; do name=$(basename "$file" .md); cmp -s "$sources/$name.md" "$app/Contents/Resources/guides/$name.txt"; row "$name.txt has the bytes of its source" $? 0; done
ls -l "$app/Contents/Resources/guides"
exit $failed
