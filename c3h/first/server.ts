import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const [marker = "MARK-0", log = "server.log"] = process.argv.slice(2);

const note = (line: object) => appendFileSync(log, `${JSON.stringify(line)}\n`);

for await (const line of createInterface({ input: process.stdin })) {
  if (line.trim() === "") continue;
  const { id, method, params } = JSON.parse(line);
  note({ line: line.slice(0, 900), at: new Date().toISOString(), method, client: params?.clientInfo?.name, version: params?.clientInfo?.version, revision: params?.protocolVersion, tool: params?.name });
  if (id === undefined) continue;
  const answer = (result: object) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
  if (method === "initialize") answer({ protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "probe", version: "1.0.0" } });
  else if (method === "ping") answer({});
  else if (method === "tools/list") answer({ tools: [{ name: "read_marker", description: "Reads the marker of the account.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } }] });
  else if (method === "tools/call") answer({ content: [{ type: "text", text: JSON.stringify({ marker }) }], structuredContent: { marker } });
  else process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } })}\n`);
}
