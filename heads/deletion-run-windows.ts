import path from "node:path";
import { type Environment, scratch, script } from "./harness.ts";
import { deletionRows } from "./installed-deletion.ts";

await script(async () => {
  const work = scratch("deletion");
  const env: Environment = Object.fromEntries(Object.entries(process.env).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]])));
  const root = process.env["INSTALLED"] ?? "";
  const home = path.join(work, "deletion-home");
  await deletionRows({ target: { engine: path.join(root, "ownmcp-engine.exe"), command: path.join(root, "ownmcp.exe"), addon: path.join(root, "ownmcp-sqlcipher.node") }, env: { ...env, LOCALAPPDATA: home }, data: path.join(home, "dev.ownmcp.desktop"), work });
});
