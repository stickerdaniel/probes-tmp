here=$(cd "$(dirname "$0")" && pwd)
stop() { echo "STOP: $1"; exit 1; }
user=$(id -un)
[[ "$user" =~ ^[a-z][a-z0-9_-]*$ ]] && [ "$HOME" = "/Users/$user" ] || stop "HOME is not the home folder of this user."
home="/Users/$user/ownmcp-test-run"
app="$home/Applications/OwnMCP.app"
bin="$app/Contents/MacOS"
data="$home/Library/Application Support/dev.ownmcp.desktop"
keys="$home/Library/Keychains/test.keychain-db"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
claude="$HOME/.local/bin/claude"
inside() { env HOME="$home" CFFIXED_USER_HOME="$home" "$@"; }
engine() { inside "$bin/ownmcp-engine" cli "$@" --json; }
running() { pgrep -f "$bin/" >/dev/null || pgrep -f "user-data-dir=$data" >/dev/null; }
ended() { for _ in $(seq 1 60); do running || return 0; sleep 1; done; return 1; }
field() { /usr/bin/python3 -I -c "import json,sys; d=json.load(sys.stdin); $1"; }
lists() { security list-keychains -d user; security default-keychain -d user; }
redirected() { [[ "$(inside security list-keychains -d user; inside security default-keychain -d user 2>&1)" != *"/Users/$user/Library/"* ]]; }
wake=com.google.GoogleUpdater.wake
woken() { launchctl print "gui/$(id -u)/$wake" >/dev/null 2>&1 && echo loaded || echo absent; }
