#!/bin/bash
cd "$1" && folder=$(mktemp -d) home=$(mktemp -d)
FOLDER=$folder bun -e '
import { build, buildLaunchers, engineEntry } from "./apps/engine/build.ts";
const folder = process.env.FOLDER;
await build(engineEntry, `${folder}/ownmcp-engine`);
await build("./apps/engine/test/stand-in-shell.ts", `${folder}/ownmcp-desktop`);
await buildLaunchers(folder);' >&2
run() { env -u XDG_DATA_HOME -u XDG_CONFIG_HOME -u CODEX_HOME -u CLAUDE_CONFIG_DIR HOME="$home" "$@"; }
show() { echo "\$ ownmcp $*"; run "$folder/ownmcp" "$@" 2>&1 | grep -v '^Starting OwnMCP'; echo "[exit code] ${PIPESTATUS[0]}"; }
assistant() {
  echo "# $1 starts OwnMCP with its settings"
  NAME=$1 PROFILE=$2 COMMAND=$folder/ownmcp-stdio INSTALLATION=$installation run bun -e '
const { NAME, PROFILE, COMMAND, INSTALLATION } = process.env;
const _meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: NAME, version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
const child = Bun.spawn([COMMAND, "--client-profile", PROFILE, "--installation", INSTALLATION], { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta } })}\n`);
child.stdin.flush();
let text = "";
for await (const chunk of child.stdout) { text += new TextDecoder().decode(chunk); if (text.includes("\n")) break; }
const { result, error } = JSON.parse(text.split("\n")[0]);
console.log(error === undefined ? `${result.tools.length} tools` : error.message);
child.kill();'
}
entry() { printf '{"type":"stdio","command":"%s","args":["--client-profile","%s","--installation","%s"]}' "$folder/ownmcp-stdio" "$1" "$installation"; }
mkdir -p "$home/.codex"
{
  show client connect --client claude-code >"$folder/first"
  installation=$(cat "$home/.local/share/dev.ownmcp.desktop/installation")
  echo "{\"mcpServers\":{\"ownmcp\":$(entry claude-code)}}" >"$home/.claude.json"
  echo "## One assistant"
  assistant "Claude Code" claude-code
  show client undo --client claude-code
  assistant "Claude Code" claude-code
  show client connect --client claude-code
  assistant "Claude Code" claude-code
  echo "## Two assistants on one profile"
  show client connect --client codex-cli --profile claude-code >>"$folder/first"
  show client undo --client claude-code
  show client undo --client claude-code --others true
} >"$folder/all" 2>&1
sed -E "s#$folder#<folder>#g; s#$home#<home>#g; s/$installation/<installation>/g" "$folder/all"
echo "=====FIRST"; sed -E "s#$folder#<folder>#g; s#$home#<home>#g; s/$installation/<installation>/g" "$folder/first"
for pid in $(ls "$folder/started" "$folder/shells" 2>/dev/null | grep -E '^[0-9]+$'); do kill "$pid" 2>/dev/null; done
rm -rf "$folder" "$home"
