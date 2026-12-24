import fs from "node:fs";
import path from "node:path";
const [tree = ""] = process.argv.slice(2);
const harness = await import(path.join(tree, "apps/engine/test/harness.ts"));
const { build, buildLaunchers, executable } = await import(path.join(tree, "apps/engine/build.ts"));
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const bundle = path.join(harness.scratch("extras"), "bundle");
fs.mkdirSync(bundle, { recursive: true });
await harness.buildEngine(bundle);
const [command, stdio] = await buildLaunchers(bundle);
const shell = path.join(bundle, executable("ownmcp-desktop"));
await build(path.join(import.meta.dir, "slow-shell.ts"), shell);
const env = harness.isolatedEnvironment();
const stop = async () => {
  await Bun.sleep(1_000);
  for (const kind of ["shells", "started"]) {
    const directory = path.join(bundle, kind);
    for (const record of fs.existsSync(directory) ? fs.readdirSync(directory) : []) {
      fs.rmSync(path.join(directory, record));
      await harness.stopPid(Number(record));
    }
  }
};
const initialize = `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "probe", version: "1" } } })}\n`;
for (const delay of [0, 4_000, 8_000, 12_000]) {
  const slow = { ...env, PROBE_DELAY: String(delay) };
  const at = Date.now();
  const child = Bun.spawn([stdio, ...stdioIn(env).slice(1)], { env: slow, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  void child.stdin.write(initialize);
  void child.stdin.flush();
  const first = child.stdout.getReader().read().then((read) => ({ ms: Date.now() - at, said: read.done ? "end of the output, no byte" : new TextDecoder().decode(read.value).slice(0, 160) }));
  const seen = await Promise.race([first, Bun.sleep(20_000).then(() => "nothing for 20 s")]);
  void child.stdin.end();
  const code = await Promise.race([child.exited, Bun.sleep(5_000).then(() => "runs on")]);
  console.log(`STDIO app after ${delay} ms: first output ${JSON.stringify(seen)}, exit ${code}, stderr ${JSON.stringify((await child.stderr.text()).slice(0, 200))}`);
  await Bun.sleep(Math.max(0, delay + 2_000 - (Date.now() - at)));
  await stop();
  const ran = await harness.run([command, "status", "show"], { env: slow, timeoutMs: 40_000 });
  console.log(`COMMAND app after ${delay} ms: exit ${ran.exitCode} after ${ran.ms} ms, stderr ${JSON.stringify(ran.stderr.slice(0, 200))}`);
  await Bun.sleep(Math.max(0, delay + 2_000 - ran.ms));
  await stop();
}
if (process.platform === "win32") {
  await Bun.sleep(1_000);
  await build(path.join(import.meta.dir, "seen-shell.ts"), shell);
  const child = Bun.spawn([command, "status", "show"], { env, cwd: import.meta.dir, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  const seen = path.join(bundle, "seen.json");
  await harness.until(async () => fs.existsSync(seen), 15_000, "The record of the start");
  await Bun.sleep(300);
  console.log(`START ${fs.readFileSync(seen, "utf8")}`);
  child.kill();
}
process.exit(0);
