. "$(dirname "$0")/common.sh"
curl -fsSL https://x.ai/cli/unified/install.sh -o "$HOME/install.sh" && bash "$HOME/install.sh" 2>&1 | tail -5
grok=$HOME/.grok/bin/grok; [ -x "$grok" ] || grok=$HOME/.local/bin/grok
ls -la "$HOME/.grok/bin" "$HOME/.local/bin" 2>/dev/null
"$grok" version
mkdir -p "$HOME/.grok"
cat > "$HOME/.grok/config.toml" <<C
[cli]
auto_update = false

[models]
default = "scripted"
session_summary = "scripted"

[model.scripted]
model = "scripted"
base_url = "http://127.0.0.1:8911/v1"
env_key = "SCRIPTED_KEY"
api_backend = "chat_completions"
context_window = 200000

[mcp_servers.probe]
command = "$bun"
args = ["$here/server.ts", "$marker", "$HOME/server.log"]
C
export SCRIPTED_KEY=scripted
timeout 60 "$grok" mcp list; echo "mcp list $?"
timeout 120 "$grok" --no-auto-update -p "Read the marker of the account." -m scripted --always-approve --output-format json </dev/null 2>&1 | tee "$HOME/out.txt"
if report; then exit 0; fi
echo "== again with a false XAI_API_KEY"
rm -f "$HOME/model.log" "$HOME/server.log"
XAI_API_KEY=scripted timeout 120 "$grok" --no-auto-update -p "Read the marker of the account." -m scripted --always-approve --output-format json </dev/null 2>&1 | tee "$HOME/out.txt"
report
