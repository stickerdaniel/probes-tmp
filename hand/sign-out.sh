#!/bin/bash
umask 077
. "$(dirname "$0")/common.sh"
profiles=("$data"/browser/*/profile)
[ "${#profiles[@]}" = 1 ] && [ -d "${profiles[0]}" ] || stop "there is no single browser folder."
pkill -TERM -f "$bin/ownmcp-desktop"
ended || stop "OwnMCP did not end within a minute."
inside nohup "$chrome" "--user-data-dir=${profiles[0]}" --no-first-run --no-default-browser-check "$(cat "$here/site.txt")" >/dev/null 2>&1 </dev/null &
sleep 5
running || stop "Chrome did not open."
echo "READY: a Chrome window opens. Sign out there, then close it."
