#!/bin/bash
set -u
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "GitHub runners only"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
out=$RUNNER_TEMP/results
work=$RUNNER_TEMP/work
login=$HOME/Library/Keychains/login.keychain-db
mkdir -p "$out" "$work"
exec > >(tee "$out/log.txt") 2>&1
within() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }
title() { printf '\n## %s\n' "$*"; }
get() { within 10 /usr/bin/security find-generic-password -s "$1" -a mirror/a/g1 -w > "$work/got" 2>/dev/null; local code=$?; [ "$(cat "$work/got")" = "$2" ] && echo "security $1: exit $code, key matches" || echo "security $1: exit $code, no key"; }

title "machine"
sw_vers -productVersion; sw_vers -buildVersion; echo "image $ImageOS $ImageVersion"; ioreg -rd1 -c IOPlatformExpertDevice | awk '/IOPlatformUUID/{print $3}' | shasum -a 256 | cut -c1-12

flags=(-Wno-deprecated-declarations -framework Security -framework CoreFoundation)
clang "${flags[@]}" -DBUILD='"N"' -o "$work/n" "$here/item.c"
clang "${flags[@]}" -DBUILD='"N+1"' -o "$work/n1" "$here/item.c"
clang "${flags[@]}" -DBUILD='"helper 1"' -o "$work/helper" "$here/item.c"
codesign -f -s - "$work/n" "$work/n1" "$work/helper" 2>/dev/null
swiftc -o "$work/click" "$here/click.swift"
swiftc -DNEXT -o "$work/se-n1" "$here/enclave.swift"

title "prototype of the engine in Bun, N and N+1, in the real login keychain"
bun --revision
bun build --compile --define 'BUILD="N"' --outfile "$work/engine-n" "$here/engine.ts" > /dev/null
bun build --compile --define 'BUILD="N+1"' --outfile "$work/engine-n1" "$here/engine.ts" > /dev/null
for file in engine-n engine-n1; do codesign -f -s - "$work/$file"; codesign -d -r- "$work/$file" 2>&1 | grep designated; done
security default-keychain -d user
"$work/engine-n" lookup product; "$work/engine-n" create product; "$work/engine-n" lookup product
"$work/engine-n1" lookup product; "$work/engine-n1" create product
"$work/engine-n" race raced; "$work/engine-n1" race raced
for round in 1 2 3 4 5; do "$work/engine-n1" lookup product; done
"$work/engine-n1" remove product; "$work/engine-n1" lookup product; "$work/engine-n1" remove product; "$work/engine-n1" remove raced
echo "control: Bun.secrets, N writes, N and N+1 read (10 s alarm, 142 is the alarm)"
within 10 "$work/engine-n" secrets-set bun; within 10 "$work/engine-n" secrets-get bun
within 10 "$work/engine-n1" secrets-get bun; echo "exit $?"
sudo pkill -x SecurityAgent; sleep 1
echo "control: C program in the login keychain"
"$work/n" create own-login; "$work/n1" read own-login
echo "fixed helper in the login keychain"
"$work/helper" create helper-login; cp "$work/helper" "$work/moved"; "$work/moved" read helper-login
echo "N+1 deletes the item of N without a prompt"
"$work/n1" delete own-login; "$work/n" read own-login

title "the key is absent from the process list"
key=$(printf 'ab%.0s' $(seq 32))
mkfifo "$work/pipe"; /usr/bin/security -i < "$work/pipe" & exec 7> "$work/pipe"
printf 'add-generic-password -s listed -a mirror/a/g1 -w %s\n' "$key" >&7; sleep 1
echo "lines with the key while security -i is alive: $(ps -axww -o args | grep -v grep | grep -c "$key")"
exec 7>&-; wait $!; echo "add exit $?"
perl -e 'sleep 3' "$key" & sleep 1; echo "control, key as an argument: $(ps -axww -o args | grep -v grep | grep -c "$key")"
get listed "$key"; /usr/bin/security delete-generic-password -s listed > /dev/null 2>&1

title "locked login keychain, prototype"
security lock-keychain "$login"; "$work/engine-n1" lookup product; "$work/engine-n1" create product
sleep 1; echo "SecurityAgent processes: $(pgrep -x SecurityAgent | wc -l | tr -d ' ')"

if [ -d "$RUNNER_TEMP/from" ]; then
  for from in "$RUNNER_TEMP"/from/first-*; do
    title "keychain file from ${from##*/first-}, read on this second Mac"
    moved=$HOME/Library/Keychains/moved-${from##*/first-}.keychain-db
    cp "$from/restored.keychain-db" "$moved"; chmod +x "$from"/helper "$from"/helper2 "$from"/n1
    security list-keychains -d user -s "$moved"; security default-keychain -d user -s "$moved"; security unlock-keychain -p changed "$moved"
    "$from/helper" read helper; "$from/helper2" read helper; "$from/n1" read own
    get tool 00112233445566778899aabbccddeeff102132435465768798a9bacbdcedfe0f
    grep '^{"[a-z]*":"[^"]*","[a-z]*":"[^"]*","[a-z]*":"' "$from/log.txt" | grep blob > "$work/enclave.json"; "$work/se-n1" read "$work/enclave.json"
    cp "$from/helper" "$work/signed-again"; codesign -f -s - "$work/signed-again" 2>/dev/null
    echo "helper $(codesign -dvvv "$from/helper" 2>&1 | grep '^CDHash=') signed again here $(codesign -dvvv "$work/signed-again" 2>&1 | grep '^CDHash=')"
  done
fi

title "the prompt for N+1 after an update"
kc=$HOME/Library/Keychains/ownmcp-probe.keychain-db
security create-keychain -p probe "$kc"; security unlock-keychain -p probe "$kc"; security set-keychain-settings "$kc"
security list-keychains -d user -s "$kc"; security default-keychain -d user -s "$kc"
ask() {
  "$work/n" create "$1"
  within 40 "$work/n1" read-ui "$1" & asked=$!
  sleep 6; screencapture -x "$out/$1-asked.png"
}
ask dev.ownmcp.desktop
osascript -e 'tell application "System Events" to tell process "SecurityAgent" to get {name, position, size} of every button of window 1' 2>&1 | head -3
osascript -e 'tell application "System Events" to tell process "SecurityAgent" to click (first button of window 1 whose name is "Deny")' 2>&1 | head -3
sleep 2; screencapture -x "$out/after-deny.png"
kill -0 $asked 2>/dev/null && { echo "still asking after the scripted click"; sudo pkill -x SecurityAgent; }
wait $asked; echo "asked exit $?"
"$work/n1" read dev.ownmcp.desktop
sudo pkill -x SecurityAgent
security list-keychains -d user -s "$login"; security default-keychain -d user -s "$login"
cp "$work"/engine-n1 "$out/" 2>/dev/null
sleep 1
exit 0
