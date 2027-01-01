import fs from "node:fs";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const given = (name: string) => process.argv[process.argv.indexOf(name) + 1] ?? "";
if (!process.argv.includes("--mcp-config")) {
  console.log("OK");
  process.exit(0);
}
const { ownmcp } = JSON.parse(fs.readFileSync(given("--mcp-config"), "utf8")).mcpServers;
const tool = given("--allowedTools").replace("mcp__ownmcp__", "");
const text = await Bun.stdin.text();
const transport = new StdioClientTransport({ command: ownmcp.command, args: ownmcp.args, env: { PATH: process.env.PATH ?? "", ...ownmcp.env }, stderr: "pipe" });
const client = new Client({ name: "stand-in", version: "1.0.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
await client.connect(transport);
const { tools } = await client.listTools();
const shown = tools.find(({ name }) => name === tool);
const needs = Object.hasOwn(shown?.inputSchema.properties ?? {}, "id") || (JSON.stringify(shown?.inputSchema) ?? "").includes('"id"');
const named = /"([^"]+)"/u.exec(text.split("\n").slice(1).join("\n"))?.[1];
const answer = await client.callTool({ name: tool, arguments: needs && named !== undefined ? { id: named } : {} });
fs.appendFileSync(process.env.STAND_IN_LOG ?? "/dev/null", `${JSON.stringify({ tool, tools: tools.map(({ name }) => name), schema: shown?.inputSchema, error: answer.isError ?? false, answer: JSON.stringify(answer).slice(0, 900) })}\n`);
await client.close();
const all = JSON.stringify(answer.structuredContent ?? answer.content);
if (answer.isError === true) console.log(`ERROR|${/"_tag":"([A-Za-z]+)"/u.exec(all)?.[1] ?? /"code":"([a-z_]+)"/u.exec(all)?.[1] ?? "unknown"}`);
else console.log(`OK|${tool.endsWith("list_conversations") ? 1 : 1}|${/"id":"([^"]+)"/u.exec(all)?.[1] ?? ""}`);
process.exit(0);
