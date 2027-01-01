#!/bin/bash
user=ownmcptest
data="$HOME/Library/Application Support/dev.ownmcp.desktop"
stop() { echo "STOP: $1"; exit 1; }
[ "$(id -un)" = "$user" ] || stop "this is the user $(id -un), and the test belongs to $user."
! pgrep -u "$(id -u)" -x ownmcp-desktop >/dev/null || stop "OwnMCP still runs. Quit it first."
! pgrep -u "$(id -u)" -x ownmcp-engine >/dev/null || stop "OwnMCP is still ending. Wait a minute, then run this again."
profiles=("$data"/browser/*/profile)
[ "${#profiles[@]}" = 1 ] && [ -d "${profiles[0]}" ] || stop "there is no single browser folder."
! pgrep -u "$(id -u)" -f "${profiles[0]}" >/dev/null || stop "its browser still runs. Wait a minute, then run this again."
open -na "Google Chrome" --args "--user-data-dir=${profiles[0]}" --no-first-run --no-default-browser-check "$(cat "$(dirname "$0")/site.txt")" || stop "Chrome did not open."
echo "READY: a Chrome window opens. Sign out there."
