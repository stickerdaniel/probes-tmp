import { test } from "bun:test";
import path from "node:path";
import { Effect } from "effect";
import { bytesOf } from "./configurator-fixture.ts";
import { device, fileOf, npm, put, real, short } from "./r2-lib.ts";
const starts = (home: string) => Bun.spawnSync([path.join(npm, "node_modules/.bin/codex"), "mcp", "list"], { env: { PATH: process.env["PATH"], HOME: home } }).exitCode;
test("inline servers without a line above", async () => {
  for (const text of [`model = "m"\nmcp_servers = { other = { command = "x" } }\n`, `mcp_servers = {}\n`]) {
    const where = real("pi"); const file = fileOf(where, "codex-cli"); put(file, text);
    const c = await device(where, (client) => Effect.result(client["client connect"]({ client: "codex-cli" })));
    console.log("RESULT inline", JSON.stringify(text), JSON.stringify(short(c)), "codex exit", starts(path.join(where.root, "home")), JSON.stringify(bytesOf(file)));
  }
});
