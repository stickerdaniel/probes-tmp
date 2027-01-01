import fs from "node:fs";
const log = process.argv[2] ?? "";
for await (const line of console) {
  fs.appendFileSync(log, `${line.slice(0, 600)}\n`);
  const { id } = JSON.parse(line);
  if (id !== undefined) console.log(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } }));
}
