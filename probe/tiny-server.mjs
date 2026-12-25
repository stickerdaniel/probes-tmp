import fs from "node:fs";
import readline from "node:readline";
const note = (what) => fs.appendFileSync(process.env["PROBE_LOG"] ?? "tiny.log", `${JSON.stringify({ at: Date.now(), what })}\n`);
note("starts");
const base = { _meta: { "io.modelcontextprotocol/serverInfo": { name: "tiny", version: "1.0.0" } }, resultType: "complete", ttlMs: 0, cacheScope: "private" };
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  note(`asked ${message.method}`);
  if (message.id === undefined) return;
  const result = message.method === "server/discover" ? { ...base, supportedVersions: ["2026-07-28"], capabilities: { tools: {} } } : message.method === "tools/list" ? { ...base, tools: [{ name: "tiny", description: "Says nothing.", inputSchema: { type: "object", properties: {} } }] } : undefined;
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, ...(result === undefined ? { error: { code: -32601, message: "Method not found" } } : { result }) })}\n`);
}).on("close", () => process.exit(0));
