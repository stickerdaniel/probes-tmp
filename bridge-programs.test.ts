import { test } from "bun:test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { compiled, executable } from "../../build.ts";
import { appOf, isAlive, opened, placeOf, settled } from "../../test/bridge/worker.ts";
import { scratch } from "../../test/harness.ts";
import { workerMode } from "./wire.ts";

const native = [...new Bun.Glob("node_modules/.bun/lightningcss-*/node_modules/lightningcss-*/*.node").scanSync({ cwd: path.join(import.meta.dir, "../../../.."), dot: true, absolute: true })].filter((file) => !file.includes("musl"));
const child = `
const tell = (name) => { try { return require(name); } catch (error) { return error.code || String(error).slice(0, 60); } };
const said = JSON.stringify({ inTree: tell("in-tree"), stray: tell("stray"), pid: process.pid });
if (process.send) { process.send(said); setInterval(() => {}, 1000); } else console.log(said);`;
const body = (outside: string) => `
const { fork, spawnSync } = require("node:child_process");
const path = require("node:path");
const file = path.join(__dirname, "child.js");
const plain = { ...process.env, BUN_BE_BUN: "1" };
const tell = (name) => { try { return require(name); } catch (error) { return error.code || String(error).slice(0, 60); } };
const forked = (options) => new Promise((resolve) => {
  const started = fork(file, [], { silent: true, ...options });
  started.on("message", (message) => resolve(JSON.parse(message)));
  started.on("exit", (code) => resolve("exit " + code));
  started.on("error", (error) => resolve(String(error)));
  setTimeout(() => resolve({ runs: "no file within 4 s", pid: started.pid }), 4000);
});
const ran = (program, args, env) => { const { status, stdout, error } = spawnSync(program, args, { env, timeout: 3000 }); return error ? String(error.code) : status === 0 ? JSON.parse(String(stdout)) : "exit " + status; };
const bun = (args, env) => { const { exitCode, stdout } = Bun.spawnSync(args, { env, stdin: "ignore", timeout: 3000 }); return exitCode === 0 ? JSON.parse(String(stdout)) : "exit " + exitCode; };
module.exports = async () => {
  const out = { inTree: tell("in-tree"), stray: tell("stray") };
  out.fork = await forked({});
  out.forkAsBun = await forked({ env: plain });
  out.spawn = ran(process.execPath, [file], process.env);
  out.spawnAsBun = ran(process.execPath, [file], plain);
  out.bunSpawn = bun([process.execPath, file], process.env);
  out.bunSpawnAsBun = bun([process.execPath, file], plain);
  const held = { exports: {} };
  try { process.dlopen(held, ${JSON.stringify(native[0])}); out.native = Object.keys(held.exports).length + " exports"; } catch (error) { out.native = String(error).slice(0, 200); }
  try { out.nativeReads = String(held.exports.bundle({ filename: ${JSON.stringify(outside)}, minify: true }).code); } catch (error) { out.nativeReads = String(error).slice(0, 200); }
  out.requireNative = tell(${JSON.stringify(native[0])});
  return out;
};`;

test("programs and native files in the worker", async () => {
  const worker = path.join(scratch("compiled"), executable("worker"));
  await compiled(path.join(import.meta.dir, "../../test/bridge/worker-entry.ts"), worker);
  const outside = path.join(scratch("outside"), "a.css");
  await Bun.write(outside, "a { color: red }");
  for (const [name, program] of [["source", undefined], ["compiled", { executable: worker, args: [workerMode] }]] as const) {
    const place = await placeOf([appOf(body(outside), { "child.js": child }), { path: "node_modules/in-tree", version: "1.0.0", files: { "index.js": 'module.exports = "found in tree";' } }], { limits: { readyMillis: 45_000 }, ...(program === undefined ? {} : { program }) });
    await mkdir(path.join(place.installation, "node_modules", "stray"), { recursive: true });
    await Bun.write(path.join(place.installation, "node_modules", "stray", "index.js"), 'module.exports = "found above";');
    const { result, close } = await opened(place.worker);
    const told = place.told() as Record<string, { pid?: number }> | undefined;
    await close();
    const pids = Object.values(told ?? {}).flatMap((each) => (typeof each === "object" && each.pid !== undefined ? [each.pid] : []));
    const gone = await settled(() => !pids.some((pid) => isAlive(pid)), 5000);
    console.log("PROGRAMS", process.platform, name, typeof result === "string" ? result : "ready", JSON.stringify(told), "children gone:", gone, pids.length);
  }
}, 100_000);
