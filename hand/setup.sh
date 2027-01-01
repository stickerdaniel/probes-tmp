#!/bin/bash
user=ownmcptest
here=$(cd "$(dirname "$0")" && pwd)
data="$HOME/Library/Application Support/dev.ownmcp.desktop"
app="$HOME/Applications/OwnMCP.app"
stop() { echo "STOP: $1"; exit 1; }
[ "$(id -un)" = "$user" ] || stop "this is the user $(id -un), and the test belongs to $user."
[ ! -e "$data" ] || stop "$data is already there."
[ ! -e "$app" ] || stop "$app is already there."
[ -d "/Applications/Google Chrome.app" ] || stop "Google Chrome is missing in /Applications."
(cd "$here" && shasum -a 256 -c files.sha256) || stop "a file differs from the one that was checked."
mount=$(mktemp -d) || stop "no folder for the disk image."
hdiutil attach -quiet -readonly -nobrowse -mountpoint "$mount" "$here"/OwnMCP.dmg || stop "the disk image does not open."
mkdir -p "$HOME/Applications"
ditto "$mount/OwnMCP.app" "$app"
copied=$?
hdiutil detach -quiet "$mount"
[ "$copied" = 0 ] || stop "the app was not copied."
mkdir -p "$HOME/Library/Application Support"
mkdir -m 700 "$data" || stop "the data folder was not made."
install -m 600 "$here/recipes.json" "$data/recipes.json" || stop "the recipe was not copied."
open "$app" || stop "the app did not open."
echo "READY: OwnMCP opens now."
