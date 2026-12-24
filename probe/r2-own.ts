import { test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { Effect } from "effect";
import { connectReport, undoReport } from "../../../packages/actions/reports.ts";
import { bytesOf } from "./configurator-fixture.ts";
import { device, fileOf, npm, put, real, short } from "./r2-lib.ts";
const starts = (home: string) => { const r = Bun.spawnSync([path.join(npm, "node_modules/.bin/codex"), "mcp", "list"], { env: { PATH: process.env["PATH"], HOME: home } }); return [r.exitCode, r.stderr.toString().split("\n").filter((l) => !l.startsWith("WARNING")).join("\n").slice(0, 500)]; };
test("by hand for the forms that get no write", async () => {
  for (const [name, text] of Object.entries({ inline: `model = "m"\nmcp_servers = { other = { command = "x" } }\n`, dottedInline: `mcp_servers.other = { command = "x" }\n`, dotted: `mcp_servers.other.command = "x"\n`, empty: `mcp_servers = {}\n` })) {
    const where = real("hand"); const file = fileOf(where, "codex-cli"); const home = path.join(where.root, "home"); put(file, text); const before = starts(home);
    const c = await device(where, (client) => Effect.result(client["client connect"]({ client: "codex-cli" }))) as any;
    const said = connectReport(c.success, { client: "codex-cli" });
    fs.writeFileSync(file, `${text}\n${c.success.step.entry}`);
    console.log("RESULT hand", name, before[0], JSON.stringify(short(c)), "codex after the step:", JSON.stringify(starts(home)), "\nSAID\n" + said + "\nFILE\n" + bytesOf(file));
  }
});
test("own entries that people and Codex change", async () => {
  for (const [name, extra] of Object.entries({ approval: `\n[mcp_servers.ownmcp.tools.ownmcp_status_show]\napproval_mode = "approve"\n`, timeout: `startup_timeout_sec = 90\n`, off: `enabled = false\n`, env: `env = { A = "1" }\n` })) {
    const where = real("own"); const file = fileOf(where, "codex-cli"); const home = path.join(where.root, "home"); put(file, `[mcp_servers.other]\ncommand = "x"\n`);
    const out = await device(where, (client) => Effect.gen(function* () {
      yield* Effect.result(client["client connect"]({ client: "codex-cli" })); fs.appendFileSync(file, extra); const before = bytesOf(file);
      const c = (yield* Effect.result(client["client connect"]({ client: "codex-cli", profile: "work" }))) as any; const wrote = bytesOf(file) !== before; const start = starts(home)[0];
      const u = (yield* Effect.result(client["client undo"]({ client: "codex-cli" }))) as any;
      return { c: short(c), step: c.success?.step?.key, wrote, start, u: short(u), kept: bytesOf(file)!.includes(extra.trim().split("\n").at(-1)!), said: c.success ? connectReport(c.success, { client: "codex-cli" }) : "" };
    }));
    console.log("RESULT own", name, JSON.stringify(out));
  }
});
void undoReport;
