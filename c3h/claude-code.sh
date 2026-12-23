. "$(dirname "$0")/common.sh"
npm install --silent --global --prefix "$HOME/npm" @anthropic-ai/claude-code@latest
claude=$HOME/npm/bin/claude
"$claude" --version
printf '{"hasCompletedOnboarding":true,"mcpServers":{"probe":{"type":"stdio","command":"%s","args":["%s","%s","%s"]}}}' "$bun" "$here/server.ts" "$marker" "$HOME/server.log" > "$HOME/.claude.json"
export ANTHROPIC_BASE_URL=http://127.0.0.1:8911 ANTHROPIC_API_KEY=scripted CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
timeout 120 "$claude" -p "Read the marker of the account." --allowedTools mcp__probe__read_marker --output-format json </dev/null 2>&1 | tee "$HOME/out.txt"
report
