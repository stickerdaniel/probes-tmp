#!/bin/bash
out=$RUNNER_TEMP/shots; mkdir -p "$out" ~/.cursor "$RUNNER_TEMP/project"
curl -fsSL -o "$RUNNER_TEMP/editor.deb" https://api2.cursor.sh/updates/download/golden/linux-x64-deb/cursor/latest
dpkg-deb -f "$RUNNER_TEMP/editor.deb" Package Version
sudo apt-get install -y -qq "$RUNNER_TEMP/editor.deb" imagemagick xdotool openbox > /dev/null 2>&1; echo "install: $?"
cp server.py "$RUNNER_TEMP/server.py"; log=$RUNNER_TEMP/server.log; : > "$log"
echo "{\"mcpServers\":{\"ownmcp\":{\"command\":\"/usr/bin/python3\",\"args\":[\"$RUNNER_TEMP/server.py\",\"$log\"]}}}" > ~/.cursor/mcp.json
echo '{"jsonrpc":"2.0","id":1,"method":"control"}' | /usr/bin/python3 "$RUNNER_TEMP/server.py" "$log" control; echo "== control"; cat "$log"; : > "$log"
export DISPLAY=:9
Xvfb :9 -screen 0 1400x900x24 > /dev/null 2>&1 &
sleep 2; openbox > /dev/null 2>&1 &
state() { import -window root "$out/$1.png"; echo "RESULT $1: starts $(grep -c ^START "$log")"; cat "$log"; }
cursor > /dev/null 2>&1 & sleep 40; state 1-plain
cursor "$RUNNER_TEMP/project" > /dev/null 2>&1 & sleep 40; state 2-folder
echo "== mcp logs"
find ~/.config/Cursor/logs -iname '*mcp*' -type f | while read -r f; do echo "-- $(basename "$f")"; cut -c1-400 "$f" | head -25; done
echo "== mcp.json after"; cat ~/.cursor/mcp.json
