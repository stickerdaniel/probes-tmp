#!/bin/bash
set -u
cd "$1"; out=$2; mkdir -p "$out"
exec > >(tee "$out/race.txt") 2>&1
sw_vers -productVersion
home=$(mktemp -d /tmp/ownmcp-race-XXXX)
cat > packages/mirror/test/race.ts <<'TS'
import { privateKeychain, unlock } from "./keychain.ts";
const [home = ""] = Bun.argv.slice(2);
await privateKeychain(home);
await unlock(home);
TS
windows() { osascript -l JavaScript -e 'ObjC.import("CoreGraphics"); const list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID)); let c = 0; for (let i = 0; i < list.count; i++) if (ObjC.unwrap(list.objectAtIndex(i).objectForKey("kCGWindowOwnerName")) === "SecurityAgent") c++; c'; }
step() { local settings=$1; shift; local at=$(perl -MTime::HiRes=time -e 'print time'); HOME=$home bun packages/mirror/test/keychain-child.ts "$settings" "$@"; perl -MTime::HiRes=time -e 'printf "  took %.2f s\n", time - $ARGV[0]' "$at"; }
click() { osascript -e "tell application \"System Events\" to tell process \"SecurityAgent\" to click (first button of window 1 whose name is \"$1\")"; }
bun packages/mirror/test/race.ts "$home"
echo "## key made"; step '{}' create:a:1
echo "## the Keychain locks after the check, product limit"; echo "windows before: $(windows)"
step '{"lockAfterCheck":true}' lookup:a
echo "windows after the answer: $(windows), tool processes: $(pgrep -f 'security find-generic-password' | wc -l | tr -d ' ')"
screencapture -x "$out/after-limit.png"
sleep 10; echo "windows 10 s later: $(windows)"
echo "## the next lookup while the dialog is open"; step '{}' lookup:a; echo "windows: $(windows)"
echo "## the person cancels"; click Cancel; sleep 1; echo "windows: $(windows)"; step '{}' lookup:a
echo "## it locks again and the person enters the password after the limit"
HOME=$home security unlock-keychain -p ownmcp-test "$home/Library/Keychains/ownmcp-test.keychain-db"
step '{"lockAfterCheck":true}' lookup:a; echo "windows: $(windows)"
osascript -e 'tell application "System Events" to tell process "SecurityAgent" to set value of text field 1 of window 1 to "ownmcp-test"'; screencapture -x "$out/password.png"; click OK
sleep 2; echo "windows: $(windows)"; step '{}' lookup:a
echo "## a creation in the same gap"
HOME=$home security unlock-keychain -p ownmcp-test "$home/Library/Keychains/ownmcp-test.keychain-db"
step '{"lockAfterCheck":true}' create:b:2; echo "windows: $(windows)"; click Cancel; sleep 1; echo "windows: $(windows)"
HOME=$home security unlock-keychain -p ownmcp-test "$home/Library/Keychains/ownmcp-test.keychain-db"; step '{}' lookup:b
echo "## the runner's own Keychain settings"; security default-keychain -d user; security list-keychains -d user
rm packages/mirror/test/race.ts; rm -rf "$home"
exit 0
