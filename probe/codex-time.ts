import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
const [tree = "", tools = ""] = process.argv.slice(2);
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const kernel = dlopen("kernel32.dll", { CreateToolhelp32Snapshot: { args: [T.u32, T.u32], returns: T.u64 }, Process32FirstW: { args: [T.u64, T.ptr], returns: T.i32 }, Process32NextW: { args: [T.u64, T.ptr], returns: T.i32 }, CloseHandle: { args: [T.u64], returns: T.i32 } }).symbols;
const snapshot = () => {
  const found: { readonly pid: number; readonly parent: number; readonly image: string }[] = [];
  const handle = kernel.CreateToolhelp32Snapshot(2, 0);
  const entry = Buffer.alloc(568);
  entry.writeUInt32LE(568, 0);
  for (let more = kernel.Process32FirstW(handle, ptr(entry)); more; more = kernel.Process32NextW(handle, ptr(entry))) found.push({ pid: entry.readUInt32LE(8), parent: entry.readUInt32LE(32), image: entry.toString("utf16le", 44, 564).split("\0")[0] ?? "" });
  kernel.CloseHandle(handle);
  return found;
};
const place = path.join(process.env["LOCALAPPDATA"] ?? "", "OwnMCP");
const temp = process.env["RUNNER_TEMP"] ?? "";
const codex = path.join(tools, readdirSync(tools, { recursive: true, encoding: "utf8" }).find((file) => /[\\/]codex\.exe$/iu.test(file)) ?? "");
const entry = stdioIn(process.env).slice(1);
const real = [path.join(place, "ownmcp-stdio.exe"), ...entry];
const launched = path.join(temp, "tiny-launched");
mkdirSync(launched, { recursive: true });
copyFileSync(path.join(place, "ownmcp-stdio.exe"), path.join(launched, "ownmcp-stdio.exe"));
copyFileSync(path.join(temp, "tiny.exe"), path.join(launched, "ownmcp-engine.exe"));
const log = path.join(temp, "session.log");
const recorded = [process.execPath, path.join(import.meta.dir, "recorder.mjs"), log, "no", "none", ...real];
const end = async (images: readonly string[]) => { for (const image of images) Bun.spawnSync(["taskkill", "/F", "/T", "/IM", image], { timeout: 10_000 }); await Bun.sleep(1_500); };
const appClosed = () => end(["ownmcp-desktop.exe", "ownmcp-desktop-real.exe", "ownmcp-engine.exe", "ownmcp-stdio.exe"]);
const appOpen = async () => { for (let attempt = 0; attempt < 5; attempt += 1) if (Bun.spawnSync([path.join(place, "ownmcp.exe"), "status", "show"], { timeout: 45_000 }).exitCode === 0) return; };
const sec = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

const session = async (label: string, server: readonly string[], env: Record<string, string>, home: string, log5: boolean) => {
  mkdirSync(home, { recursive: true });
  writeFileSync(log, "");
  const all = { PROBE_LOG: log, ...env };
  writeFileSync(path.join(home, "config.toml"), `model = "gpt-5.5"\nmodel_provider = "standin"\n[model_providers.standin]\nname = "standin"\nbase_url = "http://127.0.0.1:9/v1"\nenv_key = "STAND_IN_KEY"\nwire_api = "responses"\n[mcp_servers.probe]\ncommand = ${JSON.stringify(server[0])}\nargs = ${JSON.stringify(server.slice(1))}\n[mcp_servers.probe.env]\n${Object.entries(all).map(([name, value]) => `${name} = ${JSON.stringify(value)}`).join("\n")}\n`);
  const known = new Set(snapshot().map(({ pid }) => pid));
  const from = Date.now();
  const child = Bun.spawn([codex, "app-server"], { cwd: home, env: { ...process.env, CODEX_HOME: home, STAND_IN_KEY: "none", RUST_LOG: "info,codex_mcp=trace,codex_rmcp_client=trace,codex_core=debug,codex_app_server=debug,codex_utils_pty=trace" }, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  const events: { readonly ms: number; readonly what: string }[] = [];
  const note = (what: string, at = Date.now()) => events.push({ ms: at - from, what });
  const family = new Set([child.pid]);
  let watching = true;
  void (async () => { const apps = new Map<number, string>(); for (; watching; await Bun.sleep(50)) { const now = snapshot(); for (const { pid, parent, image } of now) { if (!known.has(pid) && !family.has(pid) && family.has(parent)) { family.add(pid); if (!/^conhost/iu.test(image)) note(`PROCESS ${image}${/^ownmcp/u.test(image) ? ` ${pid}` : ""}`); if (/^ownmcp/u.test(image)) apps.set(pid, image); } } for (const [pid, image] of apps) if (!now.some((one) => one.pid === pid)) { apps.delete(pid); note(`GONE ${image} ${pid}`); } } })();
  const each = async (stream: ReadableStream<Uint8Array>, line: (text: string) => void) => { let rest = ""; const decoder = new TextDecoder(); for await (const part of stream) { rest += decoder.decode(part, { stream: true }); const lines = rest.split("\n"); rest = lines.pop() ?? ""; lines.forEach(line); } };
  let thread = "";
  const waiting = new Map<number, () => void>();
  let over = false;
  void each(child.stdout, (line) => { try { const message = JSON.parse(line); if (message.id !== undefined) waiting.get(message.id)?.(); if (message.id === 2) thread = message.result?.thread?.id ?? ""; if (message.id === 3) note(`TOOLS that Codex has: ${(message.result?.data ?? []).map((one: { readonly name?: string; readonly tools?: object }) => `${one.name} ${Object.keys(one.tools ?? {}).length}`).join(", ") || JSON.stringify(message.error ?? message.result).slice(0, 160)}`); if (message.method === "mcpServer/startupStatus/updated") { note(`CODEX SAYS ${message.params.status}${message.params.durationMs === null ? "" : ` (its own count ${message.params.durationMs} ms)`}${message.params.error ? ` ${String(message.params.error).slice(0, 140)}` : ""}`); if (message.params.status !== "starting") over = true; } } catch {} });
  const said: { readonly ms: number; readonly line: string }[] = [];
  void each(child.stderr, (line) => { said.push({ ms: Date.now() - from, line: line.replaceAll(/\u001b\[[0-9;]*m/gu, "") }); });
  const ask = (id: number, method: string, params: object) => Promise.race([new Promise<void>((resolve) => { waiting.set(id, resolve); void child.stdin.write(`${JSON.stringify({ id, method, params })}\n`); void child.stdin.flush(); }), Bun.sleep(40_000)]).then(() => note(`answer to ${method}`));
  await ask(1, "initialize", { clientInfo: { name: "probe", title: "probe", version: "1" }, capabilities: { experimentalApi: true } });
  void child.stdin.write(`${JSON.stringify({ method: "initialized" })}\n`);
  await ask(2, "thread/start", { cwd: home, approvalPolicy: "never", sandbox: "read-only" });
  for (const until = Date.now() + 40_000; Date.now() < until && !over; ) await Bun.sleep(50);
  await ask(3, "mcpServerStatus/list", { threadId: thread, serverName: "probe" });
  await Bun.sleep(1_500);
  watching = false;
  const firsts = new Set<string>();
  for (const line of readFileSync(log, "utf8").trim().split("\n").filter((one) => one !== "")) {
    const one = JSON.parse(line);
    const what = one.what ?? (one.kind === "assistant" ? `asked ${/"method":"([^"]+)"/u.exec(one.bytes)?.[1]}` : one.kind === "ownmcp-stdio" ? "ANSWER of ownmcp-stdio" : one.kind === "stderr" ? `stderr ${one.bytes.trim().slice(0, 60)}` : `recorder ${one.kind}`);
    if (!firsts.has(what)) { firsts.add(what); note(`SERVER ${what}`, one.at); }
  }
  console.log(`TIME ${label}`);
  for (const { ms, what } of events.toSorted((one, other) => one.ms - other.ms)) console.log(`TIME    ${sec(ms).padStart(8)}  ${what}`);
  const near = said.filter(({ ms }, index) => ms - (said[index - 1]?.ms ?? 0) > 400 || (said[index + 1]?.ms ?? ms) - ms > 400);
  console.log(`TIME    log of Codex: ${said.length} lines, those beside a pause over 0.4 s:`);
  for (const { ms, line } of near.slice(0, 24)) console.log(`TIME       ${sec(ms).padStart(8)}  ${line.slice(0, 260)}`);
  if (log5) for (const { ms, line } of said.filter(({ line }) => /mcp|spawn|sandbox|shell|snapshot|job/iu.test(line)).slice(0, 40)) console.log(`TIME       mcp ${sec(ms).padStart(8)}  ${line.slice(0, 220)}`);
  child.kill("SIGKILL");
  await end(["codex.exe", "ownmcp-stdio.exe", "tiny.exe"]);
};
const groups: readonly { readonly name: string; readonly server: readonly string[]; readonly env?: Record<string, string>; readonly before: () => Promise<void> }[] = [
  { name: "tiny server", server: [path.join(temp, "tiny.exe")], before: async () => {} },
  { name: "tiny server through the launcher", server: [path.join(launched, "ownmcp-stdio.exe"), ...entry], before: async () => {} },
  { name: "ownmcp-stdio, app open", server: real, before: appOpen },
  { name: "ownmcp-stdio recorded, app open", server: recorded, before: appOpen },
  { name: "ownmcp-stdio recorded, app closed", server: recorded, before: appClosed },
  { name: "ownmcp-stdio recorded, app 12 s late", server: recorded, env: { PROBE_DELAY: "12000" }, before: async () => {
    await appClosed();
    const own = path.join(place, "ownmcp-desktop.exe");
    if (!existsSync(path.join(place, "ownmcp-desktop-real.exe"))) { renameSync(own, path.join(place, "ownmcp-desktop-real.exe")); copyFileSync(path.join(temp, "delayed-app.exe"), own); }
  } },
];
const late = groups[5];
const once = ["12000", "18000"].flatMap((delay) => late === undefined ? [] : [recorded, real].map((server) => ({ ...late, name: `ownmcp-stdio${server === recorded ? " recorded" : ""}, only the first start of the app ${Number(delay) / 1000} s late`, server, env: { PROBE_DELAY: delay, PROBE_ONCE: "1" }, before: async () => { await late.before(); rmSync(path.join(place, "probe-once"), { force: true }); } })));
await appClosed();
for (const [index, { name, server, env = {}, before }] of (process.env["CODEX_ONCE"] === "1" ? once : groups).entries()) {
  for (const round of [1, 2, 3]) {
    await before();
    const label = `${name}, session ${round}${round === 1 ? `, FIRST with this server and profile${index === 0 ? ", FIRST Codex on this machine" : ""}` : ""}`;
    let done = false;
    await Promise.race([session(label, server, env, path.join(temp, `codex-time-${index}`), false).then(() => { done = true; }), Bun.sleep(100_000).then(() => { if (!done) console.log(`TIME ${label} | over its 100 s`); })]);
  }
}
process.exit(0);
