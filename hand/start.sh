#!/bin/bash
umask 077
. "$(dirname "$0")/common.sh"
[ ! -e "$home" ] && [ ! -L "$home" ] || stop "$home is already there."
! pgrep -x ownmcp-desktop >/dev/null || stop "another OwnMCP runs. Quit it first."
! pgrep -x ownmcp-engine >/dev/null || stop "another OwnMCP is still ending."
[ -x "$chrome" ] || stop "Google Chrome is missing in /Applications."
(cd "$here" && shasum -a 256 -c files.sha256) || stop "a file differs from the one that was checked."
before=$(lists)
[ -d "$HOME/Library/LaunchAgents" ] || stop "this user has no folder for login items."
mine=()
while IFS= read -r line; do [[ "$line" =~ \"(.*)\" ]] && mine+=("${BASH_REMATCH[1]}"); done < <(security list-keychains -d user)
[[ "$(security default-keychain -d user)" =~ \"(.*)\" ]] && standard=${BASH_REMATCH[1]} || stop "this user has no default keychain."
[ "${#mine[@]}" -gt 0 ] || stop "this user has no keychain list."
mkdir "$home" && mkdir -p "$home/Applications" "$home/Library/Keychains" "$home/Library/Preferences" "$home/Library/Application Support" && mkdir "$data" && cp -Rp "$HOME/Library/LaunchAgents" "$home/agents" && woken > "$home/woken" && touch "$home/started" || stop "the test folder was not made."
mount=$(mktemp -d) && hdiutil attach -quiet -readonly -nobrowse -mountpoint "$mount" "$here/OwnMCP.dmg" || stop "the disk image does not open."
ditto "$mount/OwnMCP.app" "$app"
copied=$?
hdiutil detach -quiet "$mount"
[ "$copied" = 0 ] || stop "the app was not copied."
install -m 600 "$here/recipes.json" "$data/recipes.json" || stop "the recipe was not copied."
redirected || stop "the keychain settings do not follow the test folder. Nothing was changed."
word=$(uuidgen)
inside security create-keychain -p "$word" "$keys" && inside security set-keychain-settings "$keys" && inside security list-keychains -d user -s "$keys" && inside security default-keychain -d user -s "$keys" && inside security unlock-keychain -p "$word" "$keys"
made=$?
if [ "$before" != "$(lists)" ]; then
  security list-keychains -d user -s "${mine[@]}"
  security default-keychain -d user -s "$standard"
  [ "$before" = "$(lists)" ] && stop "the keychain list of this user had changed and is restored." || stop "CALL ME: the keychain list of this user changed and is not restored. It was: $before"
fi
[ "$made" = 0 ] && redirected || stop "the keychain of the test was not made."
cd "$home" || stop "the test folder is gone."
inside nohup "$bin/ownmcp-desktop" >/dev/null 2>&1 </dev/null &
ready=
for _ in $(seq 1 60); do inside "$bin/ownmcp-engine" doctor >/dev/null 2>&1 && ready=yes && break; sleep 1; done
[ -n "$ready" ] || stop "OwnMCP did not answer within a minute."
installation=$(cat "$data/installation")
[[ "$installation" =~ ^[A-Za-z0-9_-]{8,64}$ ]] || stop "the installation has no identifier."
printf '{"mcpServers":{"ownmcp":{"type":"stdio","command":"%s","args":["--installation","%s"],"env":{"HOME":"%s","CFFIXED_USER_HOME":"%s"}}}}\n' "$bin/ownmcp-stdio" "$installation" "$home" "$home" > "$home/mcp.json" || stop "the settings for Claude Code were not written."
echo "READY: OwnMCP is open."
