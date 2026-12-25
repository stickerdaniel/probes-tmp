import fs from "node:fs";
import path from "node:path";
const [tree = ""] = process.argv.slice(2);
const harness = await import(path.join(tree, "apps/engine/test/harness.ts"));
const { build, buildLaunchers } = await import(path.join(tree, "apps/engine/build.ts"));
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const bundle = path.join(harness.scratch("group"), "bundle");
fs.mkdirSync(bundle);
await harness.buildEngine(bundle);
const [command, stdio] = await buildLaunchers(bundle);
await build(path.join(tree, "apps/engine/test/stand-in-shell.ts"), path.join(bundle, "ownmcp-desktop"));
const env = harness.isolatedEnvironment();
const groupOf = (pid: number) => Bun.spawnSync(["ps", "-o", "pgid=", "-p", String(pid)]).stdout.toString().trim();
for (const signal of ["SIGTERM", "SIGKILL"] as const) {
  const child = Bun.spawn([stdio, ...stdioIn(env).slice(1)], { env, detached: true, stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  void child.stdin.write(harness.requestLines(["server/discover"], ["tools/call", { name: "ownmcp_status_show", arguments: {} }]));
  void child.stdin.flush();
  await Bun.sleep(3_000);
  const pids = (kind: string) => (fs.existsSync(path.join(bundle, kind)) ? fs.readdirSync(path.join(bundle, kind)).map(Number) : []);
  const [app, engine] = [pids("shells"), pids("started")];
  const groups = { server: groupOf(child.pid), app: app.map(groupOf), engine: engine.map(groupOf) };
  process.kill(-child.pid, signal);
  await child.exited;
  await Bun.sleep(1_000);
  const ran = await harness.run([command, "status", "show"], { env });
  console.log(`GROUP ${process.platform} ${signal} | server pid ${child.pid}, groups ${JSON.stringify(groups)} | after the end of the group: app runs ${app.every((pid) => groupOf(pid) !== "")} (${app.length}), engine runs ${engine.every((pid) => groupOf(pid) !== "")} (${engine.length}) | next command exit ${ran.exitCode} after ${ran.ms} ms, started an app again ${ran.stderr.includes("Starting")}`);
  for (const kind of ["shells", "started"]) for (const pid of pids(kind)) { fs.rmSync(path.join(bundle, kind, String(pid))); await harness.stopPid(pid); }
}
process.exit(0);
