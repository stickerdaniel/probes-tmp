import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const [name = "", command = "", ...args] = process.argv.slice(2);
const say = (...words: unknown[]) => console.log(`assistant ${name}:`, ...words);
const client = new Client({ name: "codex-mcp-client", version: "0.180.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
const timer = setTimeout(() => (say("no answer within 15 s"), process.exit(2)), 15_000);
try {
  await client.connect(new StdioClientTransport({ command, args, env: process.env as Record<string, string>, stderr: "ignore" }));
  const { tools } = await client.listTools();
  say("tools", tools.length, tools.map((tool) => tool.name).join(" ").slice(0, 300));
  for (const tool of ["ownmcp_status_show", "ownmcp_settings_show", "ownmcp_client_list"]) {
    if (!tools.some((other) => other.name === tool)) continue;
    say("calls", tool, JSON.stringify(await client.callTool({ name: tool, arguments: {} })).slice(0, 400));
  }
} catch (error) {
  say("refused", String(error).slice(0, 300));
}
clearTimeout(timer);
process.exit(0);
