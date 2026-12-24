set -u
dmg=$1
sources=$2
root=$(mktemp -d)
hdiutil attach -readonly -nobrowse -mountpoint "$root/dmg" "$dmg" > /dev/null
ditto "$root/dmg/OwnMCP.app" "$root/OwnMCP.app"
hdiutil detach "$root/dmg" > /dev/null
app="$root/OwnMCP.app"
failed=0
row() { if [ "$2" = "$3" ]; then echo "PASS $1: $2"; else echo "FAIL $1: $2, expected $3"; failed=1; fi; }
verify() { codesign --verify --strict --deep "$app" > "$root/verify" 2>&1; echo $?; }
row "the installed app has a valid signature" "$(verify)" 0
for name in local leave-client; do
  cmp -s "$sources/$name.md" "$app/Contents/Resources/guides/$name.txt"; row "$name.txt has the bytes of its source" $? 0
  row "the seal lists $name.txt" "$(plutil -extract files2 json -o - "$app/Contents/_CodeSignature/CodeResources" | jq --arg n "Resources/guides/$name.txt" 'has($n)')" true
done
open -a TextEdit "$app/Contents/Resources/guides/local.txt"; row "TextEdit opens local.txt" $? 0
for _ in $(seq 20); do pgrep -x TextEdit > /dev/null && break; sleep 1; done
sleep 8
pgrep -x TextEdit > /dev/null; row "TextEdit runs with the guide" $? 0
echo "attributes: $(xattr -l "$app/Contents/Resources/guides/local.txt")"
pkill -x TextEdit
row "the signature is valid after TextEdit had the guide open" "$(verify)" 0
printf 'x' >> "$app/Contents/Resources/guides/local.txt"
row "a changed guide breaks the signature" "$(verify)" 1
cat "$root/verify"
rm -rf "$root"
exit $failed
