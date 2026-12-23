#!/bin/bash
set -u
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "GitHub runners only"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
out=$RUNNER_TEMP/results
work=$RUNNER_TEMP/work
kc=$HOME/Library/Keychains/ownmcp-probe.keychain-db
mkdir -p "$out" "$work"
exec > >(tee "$out/log.txt") 2>&1
within() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }
title() { printf '\n## %s\n' "$*"; }
windows() { osascript -e 'tell application "System Events" to if exists process "SecurityAgent" then return count of windows of process "SecurityAgent"' 2>&1; }
clear_agent() { sudo pkill -x SecurityAgent; sleep 1; }

title "machine"; sw_vers -productVersion; echo "image $ImageOS $ImageVersion"
flags=(-Wno-deprecated-declarations -framework Security -framework CoreFoundation)
for build in N N+1 N+2; do clang "${flags[@]}" -DBUILD="\"$build\"" -o "$work/ownmcp-engine-$build" "$here/item.c"; codesign -f -s - "$work/ownmcp-engine-$build" 2>/dev/null; done
bun build --compile --define 'BUILD="N"' --outfile "$work/engine" "$here/engine.ts" > /dev/null; codesign -f -s - "$work/engine" 2>/dev/null
security create-keychain -p probe "$kc"; security unlock-keychain -p probe "$kc"; security set-keychain-settings "$kc"
security list-keychains -d user -s "$kc"; security default-keychain -d user -s "$kc"

title "Always Allow, then the next update"
"$work/ownmcp-engine-N" create dev.ownmcp.desktop
within 30 "$work/ownmcp-engine-N+1" read-ui dev.ownmcp.desktop & asked=$!
sleep 4
osascript -e 'tell application "System Events" to tell process "SecurityAgent"
set value of text field 1 of window 1 to "probe"
click (first button of window 1 whose name is "Always Allow")
end tell' 2>&1
wait $asked; echo "asked exit $?"
"$work/ownmcp-engine-N+1" read dev.ownmcp.desktop
"$work/ownmcp-engine-N+2" read dev.ownmcp.desktop

title "a locked keychain opens no window through the prototype"
"$work/engine" create product
clear_agent; security lock-keychain "$kc"
"$work/engine" lookup product; "$work/engine" create other; sleep 2
echo "windows after the prototype: $(windows)"; screencapture -x "$out/locked-prototype.png"
echo "control: security without the check"
within 6 /usr/bin/security find-generic-password -s product -a mirror/a/g1 -w & asked=$!
sleep 3; echo "windows while security asks: $(windows)"; wait $asked; echo "exit $?"
sleep 1; echo "windows 1 s after security was killed: $(windows)"
clear_agent; security unlock-keychain -p probe "$kc"; "$work/engine" lookup product

title "the helper signed again under its own name"
mkdir -p "$work/a" "$work/b" "$work/c"
clang "${flags[@]}" -DBUILD='"helper"' -o "$work/a/ownmcp-key" "$here/item.c"; codesign -f -s - "$work/a/ownmcp-key" 2>/dev/null
cp "$work/a/ownmcp-key" "$work/b/"; codesign -f -s - "$work/b/ownmcp-key" 2>/dev/null
cp "$work/a/ownmcp-key" "$work/c/"; codesign -f -s - -o runtime "$work/c/ownmcp-key" 2>/dev/null
for d in a b c; do echo "$d $(codesign -d -r- "$work/$d/ownmcp-key" 2>&1 | grep designated)"; done
"$work/a/ownmcp-key" create helper; "$work/b/ownmcp-key" read helper; "$work/c/ownmcp-key" read helper
sleep 1
exit 0
