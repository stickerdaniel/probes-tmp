#!/bin/bash
. "$(dirname "$0")/common.sh"
[ "$home" = "/Users/$(id -un)/ownmcp-test-run" ] && [ ! -L "$home" ] && [ -d "$home" ] && [ "$(cd "$home" && pwd -P)" = "$home" ] && [ -O "$home" ] && [ -f "$home/started" ] || stop "$home is not the folder that start.sh made."
pkill -TERM -f "$bin/ownmcp-desktop"
pkill -TERM -f "user-data-dir=$data"
ended || stop "a program of the test still runs."
plist="$HOME/Library/LaunchAgents/$wake.plist"
if [ "$(cat "$home/woken")" = absent ] && [ ! -e "$home/agents/$wake.plist" ] && [ -f "$plist" ] && [ ! -L "$plist" ] && grep -qF "$home/" "$plist"; then
  launchctl bootout "gui/$(id -u)/$wake" >/dev/null 2>&1
  rm -f "/Users/$(id -un)/Library/LaunchAgents/com.google.GoogleUpdater.wake.plist"
  echo "The updater that the Chrome of the test had set up is removed."
fi
[ "$(woken)" = "$(cat "$home/woken")" ] || stop "CALL ME: a service of Chrome's updater changed. Nothing was deleted."
diff -rq "$HOME/Library/LaunchAgents" "$home/agents" || stop "CALL ME: the login items of this user changed. Nothing was deleted, the old ones are in $home/agents."
[[ "$(lists)" != *"$home"* ]] || stop "the keychain list of this user names the test folder."
redirected && inside security lock-keychain "$keys"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u "$app" >/dev/null 2>&1
socket=/tmp/dev_ownmcp_desktop_si.sock
[ -S "$socket" ] && [ -O "$socket" ] && ! pgrep -x ownmcp-desktop >/dev/null && rm -f /tmp/dev_ownmcp_desktop_si.sock
echo "Outside the test folder, named after the app and changed since the start:"
find "$HOME/Library" -iname '*ownmcp*' -newer "$home/started" 2>/dev/null
ls -d /tmp/dev_ownmcp_desktop* 2>/dev/null
echo "End of the list."
rm -rf "/Users/$(id -un)/ownmcp-test-run"
[ ! -e "$home" ] || stop "$home is still there."
echo "READY: the test folder is gone."
