import path from "node:path";
import { type Environment, run, scratch, script } from "./harness.ts";
import { unlockedKeyring } from "./login-keyring.ts";

await script(async () => {
  const work = scratch("look");
  const env: Environment = Object.fromEntries(Object.entries(process.env).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]])));
  await unlockedKeyring(env, path.join(work, "keyring-home"));
  const home = path.join(work, "home");
  const data = path.join(home, "dev.ownmcp.desktop");
  const own = { ...env, XDG_DATA_HOME: home };
  const child = async (...words: ReadonlyArray<string>) => console.log(words.join(" "), JSON.stringify(await run([process.execPath, path.join(import.meta.dir, "mirror-start-child.ts"), data, ...words], { env: { ...own, OWNMCP_START_CREDENTIALS: "system", OWNMCP_TEST_ADDON: "/usr/lib/ownmcp/ownmcp-sqlcipher.node" }, cwd: work, timeoutMs: 60_000 })));
  await child("enrol", "deletion0001,deletion0002");
  await child("seed", "deletion0001,deletion0002");
  await child("stored", "deletion0001,deletion0002");
  const engine = Bun.spawn(["/usr/bin/ownmcp-engine", "daemon"], { env: own, stdin: "ignore", stdout: "inherit", stderr: "inherit" });
  await Bun.sleep(5000);
  for (const words of [["doctor", "--json"], ["storage", "show", "--json"], ["account", "list", "--json"], ["account", "disconnect", "--account", "deletion0001", "--json"], ["account", "delete-data", "--input", "-", "--json"]])
    console.log(words.join(" "), JSON.stringify(await run(["/usr/bin/ownmcp", ...words], { env: own, cwd: work, stdin: JSON.stringify({ account: "deletion0001", classes: ["mirror", "browser"] }), timeoutMs: 60_000 })).slice(0, 4000));
  console.log(await run(["ls", "-lR", data], { env }).then((ran) => ran.stdout));
  engine.kill();
  await engine.exited;
});
