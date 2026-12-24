import path from "node:path";
import { type Environment, scratch, script } from "./harness.ts";
import { deletionRows } from "./installed-deletion.ts";
import { keyringLock, unlockedKeyring } from "./login-keyring.ts";

await script(async () => {
  const work = scratch("deletion");
  const env: Environment = Object.fromEntries(Object.entries(process.env).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]])));
  const home = path.join(work, "keyring-home");
  await unlockedKeyring(env, home);
  const data = path.join(work, "deletion-home");
  await deletionRows({ target: { engine: "/usr/bin/ownmcp-engine", command: "/usr/bin/ownmcp", addon: "/usr/lib/ownmcp/ownmcp-sqlcipher.node" }, env: { ...env, XDG_DATA_HOME: data }, data: path.join(data, "dev.ownmcp.desktop"), work, keyLock: keyringLock(env, home) });
});
