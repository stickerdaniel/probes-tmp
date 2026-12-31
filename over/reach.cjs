if (process.env.REACH_DEPTH) process.exit(9); delete process.env.BUN_OPTIONS; process.env.REACH_DEPTH = "1";
const realExit = process.exit.bind(process); process.exit = () => undefined; const open = setInterval(() => undefined, 1000);
const wasm = new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,3,2,1,0,7,5,1,1,102,0,0,10,6,1,4,0,65,42,11]);
const reach = {
  "WebAssembly.instantiate": async () => (await WebAssembly.instantiate(wasm)).instance.exports.f(),
  "new WebAssembly.Module": () => new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports.f(),
  "node:http2": () => typeof require("node:http2").connect,
  "node:http2 use": () => { const s = require("node:http2").createServer(); s.close(); return "server"; },
  "node:vm": () => require("node:vm").runInNewContext("1+1"),
  "node:v8": () => require("node:v8").deserialize(require("node:v8").serialize({ a: 1 })).a,
  "node:repl": () => typeof require("node:repl").start,
  "node:worker_threads": () => new Promise((ok, no) => { const { Worker } = require("node:worker_threads"); const w = new Worker("require('node:worker_threads').parentPort.postMessage(42)", { eval: true }); w.on("message", (m) => (w.terminate(), ok(m))); w.on("error", no); }),
  "worker_threads isMainThread": () => require("node:worker_threads").isMainThread,
  "Worker": () => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob(["postMessage(42)"]))); w.onmessage = (m) => (w.terminate(), ok(m.data)); w.onerror = (e) => no(new Error(e.message)); }),
  "node:perf_hooks createHistogram": () => typeof require("node:perf_hooks").createHistogram().record,
  "node:perf_hooks monitorEventLoopDelay": () => typeof require("node:perf_hooks").monitorEventLoopDelay().enable,
  "node:perf_hooks performance": () => typeof require("node:perf_hooks").performance.now(),
  "Intl.NumberFormat": () => new Intl.NumberFormat("de").format(1234.5),
  "Number toLocaleString": () => (1234.5).toLocaleString("en"),
  "Intl.PluralRules": () => new Intl.PluralRules("en").select(1),
  "Intl.RelativeTimeFormat": () => new Intl.RelativeTimeFormat("en").format(-1, "day"),
  "Intl.DisplayNames": () => new Intl.DisplayNames("en", { type: "region" }).of("DE"),
  "Intl.DurationFormat": () => new Intl.DurationFormat("en").format({ hours: 1 }),
  "Intl.DateTimeFormat": () => new Intl.DateTimeFormat("de", { dateStyle: "long", timeZone: "UTC" }).format(0),
  "Intl.Segmenter": () => [...new Intl.Segmenter("en").segment("ab")].length,
  "Intl.Collator": () => "a".localeCompare("b", "sv"),
  "bun:jsc": () => typeof require("bun:jsc").heapStats,
  "bun:sqlite": () => new (require("bun:sqlite").Database)(":memory:").query("select 1 as a").get().a,
  "node:zlib gzip": () => require("node:zlib").gunzipSync(require("node:zlib").gzipSync("x")).toString(),
  "node:zlib brotli": () => require("node:zlib").brotliDecompressSync(require("node:zlib").brotliCompressSync("x")).toString(),
  "node:zlib zstd": () => require("node:zlib").zstdDecompressSync(require("node:zlib").zstdCompressSync("x")).toString(),
  "node:crypto x25519": () => require("node:crypto").generateKeyPairSync("x25519").publicKey.type,
  "crypto.subtle": async () => (await crypto.subtle.digest("SHA-256", new Uint8Array(1))).byteLength,
  "node:assert diff": () => { try { require("node:assert").deepStrictEqual({ a: 1 }, { a: 2 }); } catch (e) { return e.code; } },
  "node:async_hooks": () => new (require("node:async_hooks").AsyncLocalStorage)().run(1, () => 1),
  "node:child_process": () => typeof require("node:child_process").execFileSync(process.platform === "win32" ? "whoami" : "true").length,
  "node:net": () => typeof require("node:net").connect, "node:tls": () => typeof require("node:tls").connect,
  "node:dgram": () => { const s = require("node:dgram").createSocket("udp4"); s.close(); return "socket"; },
  "WebSocket": () => typeof WebSocket, "eval": () => eval("1+1"), "new Function": () => new Function("return 2")(),
  "import json": async () => (await import(require("node:url").pathToFileURL(__dirname + "/x.json").href)).default.a, "import ts": async () => (await import(require("node:url").pathToFileURL(__dirname + "/x.ts").href)).a,
  "HTMLRewriter": () => new HTMLRewriter().transform("<a>").length, "structuredClone": () => structuredClone({ a: 1 }).a,
  "process.report": () => typeof process.report.getReport,
};
(async () => {
  const told = {};
  for (const [name, use] of Object.entries(reach)) try { told[name] = "ok " + String(await use()); } catch (e) { told[name] = `THROWS ${e.code ?? e.name}: ${String(e.message).split("\n")[0].slice(0, 170)}`; }
  require("node:fs").writeFileSync(process.env.REACH_OUT, JSON.stringify(told)); realExit(0);
})();
