#!/bin/bash
out=$RUNNER_TEMP/shots; mkdir -p "$out"
curl -fsSL -o "$RUNNER_TEMP/editor.deb" https://api2.cursor.sh/updates/download/golden/linux-x64-deb/cursor/latest
sha256sum "$RUNNER_TEMP/editor.deb"; dpkg-deb -f "$RUNNER_TEMP/editor.deb" Package Version Maintainer
sudo apt-get install -y -qq "$RUNNER_TEMP/editor.deb" imagemagick xdotool openbox > /dev/null 2>&1; echo "install: $?"
echo "== desktop files"; grep -H -E '^(Exec|MimeType|Name)=' /usr/share/applications/cursor*.desktop
printf '#!/bin/sh\necho started >> "%s/started"\nexec cat\n' "$RUNNER_TEMP" > "$RUNNER_TEMP/probe-server"; chmod +x "$RUNNER_TEMP/probe-server"
link() { python3 -I - "$1" "$2" <<'P'
import base64,json,sys,urllib.parse as u
c=json.dumps({"command":sys.argv[2],"args":["--client-profile","grok-build","--installation","probe"]},separators=(",",":"))
print("cursor://anysphere.cursor-deeplink/mcp/install?"+u.urlencode({"name":sys.argv[1],"config":base64.b64encode(c.encode()).decode()}))
P
}
export DISPLAY=:9
Xvfb :9 -screen 0 1400x900x24 > /dev/null 2>&1 &
sleep 2; openbox > /dev/null 2>&1 &
state() {
  import -window root "$out/$1.png"
  echo "== $1"
  xdotool search --onlyvisible --name '' 2>/dev/null | while read -r w; do xdotool getwindowname "$w"; done | sort -u | grep -v '^$'
  [ -e ~/.cursor/mcp.json ] && { echo "mcp.json:"; cat ~/.cursor/mcp.json; echo; } || echo "no mcp.json"
  [ -e "$RUNNER_TEMP/started" ] && echo "RESULT $1: program STARTED" || echo "RESULT $1: program not started"
  echo "processes: $(pgrep -fc /usr/share/cursor/cursor)"
}
first=$(link ownmcp "$RUNNER_TEMP/probe-server"); echo "$first"
cursor --open-url "$first" > "$RUNNER_TEMP/first.log" 2>&1 &
sleep 25; state 1-link-while-closed
cursor --open-url "$(link ownmcp-two "$RUNNER_TEMP/probe-server")" > "$RUNNER_TEMP/second.log" 2>&1 &
sleep 12; state 2-link-while-open
tail -20 "$RUNNER_TEMP/first.log" "$RUNNER_TEMP/second.log" | cut -c1-300
echo "== logs that name the link"
grep -rIn -i -E "deeplink|mcp/install|open-url|ownmcp" ~/.config/Cursor/logs 2>/dev/null | cut -c1-400 | head -40
find ~/.config/Cursor/logs -type f | head -40
