#!/bin/bash
umask 077
. "$(dirname "$0")/common.sh"
profiles=("$data"/browser/*/profile)
[ "${#profiles[@]}" = 1 ] && [ -d "${profiles[0]}" ] || stop "there is no single browser folder."
pkill -TERM -f "$bin/ownmcp-desktop"
ended || stop "OwnMCP did not end within a minute."
port=()
[ "$1" = agent ] && port=(--remote-debugging-port=0 --remote-debugging-address=127.0.0.1) && rm -f "${profiles[0]}/DevToolsActivePort"
inside nohup "$chrome" ${port[@]+"${port[@]}"} "--user-data-dir=${profiles[0]}" --no-first-run --no-default-browser-check --disable-updater-scheduler "$(cat "$here/site.txt")" >/dev/null 2>&1 </dev/null &
sleep 5
running || stop "Chrome did not open."
[ "$1" != agent ] || (sleep 600; pkill -TERM -f "user-data-dir=${profiles[0]}") >/dev/null 2>&1 </dev/null &
[ "$1" != agent ] || echo "PORT: $(head -n 1 "${profiles[0]}/DevToolsActivePort")"
echo "READY: a Chrome window opens. Sign out there, then close it."
