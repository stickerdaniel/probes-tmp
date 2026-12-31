if (process.env.REACH_DEPTH) process.exit(9); delete process.env.BUN_OPTIONS; process.env.REACH_DEPTH = "1";
const realExit = process.exit.bind(process); process.exit = () => undefined; const open = setInterval(() => undefined, 1000);
const fs = require("node:fs"), cp = require("node:child_process"), dir = fs.mkdtempSync(require("node:os").tmpdir() + "/reach-");
fs.writeFileSync(dir + "/a.js", "module.exports = 5; if (process.send) process.send('child');"); fs.writeFileSync(dir + "/t.test.js", "test('a', () => {})");
fs.writeFileSync(dir + "/s.js", "console.log('ran script')");
const said = (r) => `exit ${r.status} ${String(r.stdout).trim().split("\n")[0].slice(0, 90)} | ${String(r.stderr).trim().split("\n")[0].slice(0, 150)}`;
const self = (args, env = {}) => said(cp.spawnSync(process.execPath, args, { env: { PATH: process.env.PATH, HOME: process.env.HOME, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, ...env }, timeout: 15000, cwd: dir }));
const reach = {
  "Bun.build": async () => (await Bun.build({ entrypoints: [dir + "/a.js"] })).outputs.length,
  "Bun.build compile": async () => (await Bun.build({ entrypoints: [dir + "/a.js"], compile: { outfile: dir + "/out" } })).success,
  "Bun.Transpiler": () => new Bun.Transpiler({ loader: "ts" }).transformSync("const a: number = 1").length > 0,
  "Bun.plugin": () => typeof Bun.plugin({ name: "x", setup() {} }), "bun:test": () => typeof require("bun:test").expect, "node:test": () => typeof require("node:test").test,
  "Bun.$": async () => (await Bun.$`echo shell`.text()).trim(), "Bun.$ with bun": async () => { const r = await Bun.$`bun --version`.nothrow().quiet(); return `exit ${r.exitCode} ${r.stdout}`.trim(); },
  "node:inspector": () => typeof require("node:inspector").Session, "bun:ffi cc": () => typeof require("bun:ffi").cc, "Bun.Archive": () => typeof Bun.Archive, "Bun.WebView": () => typeof Bun.WebView,
  "import absent": async () => { try { await import("absent-package-xyz"); } catch (e) { return e.code; } },
  "fork": () => new Promise((ok) => { const c = cp.fork(dir + "/a.js", [], { silent: true, env: { PATH: process.env.PATH, HOME: process.env.HOME, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP } }); let err = ""; c.stderr.on("data", (x) => (err += x)); c.on("message", (m) => ok("message " + m)); c.on("exit", (n) => ok(`exit ${n} ${err.trim().split("\n")[0].slice(0, 160)}`)); setTimeout(() => { c.kill(); ok("no answer in 10 s"); }, 10000).unref(); }),
  "self script": () => self([dir + "/s.js"]), "self script BE_BUN": () => self([dir + "/s.js"], { BUN_BE_BUN: "1" }), "self -e BE_BUN": () => self(["-e", "console.log(1)"], { BUN_BE_BUN: "1" }),
  "self test BE_BUN": () => self(["test", dir + "/t.test.js"], { BUN_BE_BUN: "1" }), "self x BE_BUN": () => self(["x", "--help"], { BUN_BE_BUN: "1" }), "self --version BE_BUN": () => self(["--version"], { BUN_BE_BUN: "1" }), "self --revision BE_BUN": () => self(["--revision"], { BUN_BE_BUN: "1" }),
};
(async () => {
  const told = {};
  for (const [name, use] of Object.entries(reach)) try { told[name] = "ok " + String(await use()); } catch (e) { told[name] = `THROWS ${e.code ?? e.name}: ${String(e.message).split("\n")[0].slice(0, 200)}`; }
  fs.writeFileSync(process.env.REACH_OUT, JSON.stringify(told)); fs.rmSync(dir, { recursive: true, force: true }); realExit(0);
})();
