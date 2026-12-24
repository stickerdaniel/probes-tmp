import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const win = process.platform === "win32";
const mac = process.platform === "darwin";
const binary = win ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : mac ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome";
type Row = { pid: number; parent: number; args: string };
const rows = (): Row[] => {
  if (win) {
    const out = execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress"], { encoding: "utf8", maxBuffer: 1 << 26 });
    return [JSON.parse(out)].flat().map((r: any) => ({ pid: r.ProcessId, parent: r.ParentProcessId, args: String(r.CommandLine) }));
  }
  return execFileSync("ps", ["-axww", "-o", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").flatMap((l) => { const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l); return m === null ? [] : [{ pid: Number(m[1]), parent: Number(m[2]), args: m[3]! }]; });
};
const family = (root: number) => { const all = rows(); const found = new Set([root]); for (let n = 0; n !== found.size; ) { n = found.size; for (const r of all) if (found.has(r.parent)) found.add(r.pid); } return all.filter((r) => found.has(r.pid)); };
let nt: any;
if (win) {
  const { dlopen } = await import("bun:ffi");
  const kernel = dlopen("kernel32.dll", { OpenProcess: { args: ["u32", "i32", "u32"], returns: "ptr" }, CloseHandle: { args: ["ptr"], returns: "i32" } }).symbols;
  const native = dlopen("ntdll.dll", { NtSuspendProcess: { args: ["ptr"], returns: "i32" }, NtResumeProcess: { args: ["ptr"], returns: "i32" } }).symbols;
  nt = (pid: number, stop: boolean) => { const h = kernel.OpenProcess(0x0800, 0, pid); const status = stop ? native.NtSuspendProcess(h) : native.NtResumeProcess(h); kernel.CloseHandle(h); return status; };
}
const hold = (pids: number[], stop: boolean) => { let held = 0; for (const p of pids) try { if (win) { const s = nt(p, stop); if (s !== 0) throw new Error(`status ${s}`); } else process.kill(p, stop ? "SIGSTOP" : "SIGCONT"); held++; } catch (e) { console.log(`NOTE ${process.platform} process ${p} ${stop ? "not stopped" : "not resumed"}: ${String(e)}`); } if (stop && pids.length > 0 && held === 0) throw new Error("nothing stopped"); return held; };
const got: string[] = [];
const site = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 0, async fetch(q) {
  const u = new URL(q.url);
  if (u.pathname === "/send") { got.push(u.searchParams.get("n")!); return new Response("ok"); }
  if (u.pathname === "/silent") { got.push(u.searchParams.get("n")!); return new Promise<Response>(() => {}); }
  return new Response("<!doctype html><title>x</title>ok", { headers: { "content-type": "text/html", "set-cookie": "a=1; Path=/" } });
} });
const origin = `http://127.0.0.1:${site.port}`;
const session = async (round: number, scope: string) => {
  const dir = mkdtempSync(path.join(tmpdir(), "fz-"));
  const chrome = spawn(binary, [`--user-data-dir=${dir}`, "--remote-debugging-port=0", "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", ...(mac ? ["--use-mock-keychain"] : []), "about:blank"], { stdio: "ignore" });
  const file = path.join(dir, "DevToolsActivePort");
  for (let i = 0; i < 600 && !existsSync(file); i++) await Bun.sleep(100);
  await Bun.sleep(300);
  const [port, at] = readFileSync(file, "utf8").split("\n");
  const ws = new WebSocket(`ws://127.0.0.1:${port}${at}`); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map<number, (v: any) => void>(); ws.onmessage = (m) => { const v = JSON.parse(String(m.data)); wait.get(v.id)?.(v); };
  const ask = (method: string, params: object = {}, sessionId?: string, ms = 5000): Promise<any> => { const n = ++id; const t = performance.now(); return Promise.race([new Promise((r) => { wait.set(n, (v) => r({ ms: Math.round(performance.now() - t), v })); ws.send(JSON.stringify({ id: n, method, params, sessionId })); }), Bun.sleep(ms).then(() => undefined)]); };
  const made = await ask("Target.createTarget", { url: `${origin}/` }, undefined, 30_000);
  const { v: { result: { sessionId } } } = await ask("Target.attachToTarget", { targetId: made.v.result.targetId, flatten: true }, undefined, 30_000);
  await Bun.sleep(1500);
  const all = family(chrome.pid!);
  const main = win ? all.find((r) => !r.args.includes("--type="))!.pid : chrome.pid!;
  const pids = scope === "none" || scope === "slow" ? [] : scope === "main" ? [main] : scope === "network" ? all.filter((r) => r.args.includes("network.mojom.NetworkService")).map((r) => r.pid) : all.filter((r) => r.args.includes("--type=renderer") && !r.args.includes("--extension-process")).map((r) => r.pid);
  if (pids.length === 0 && scope !== "none" && scope !== "slow") throw new Error(`no process for ${scope}`);
  const questions = async () => {
    const q: [string, any][] = [["Browser.getVersion", ask("Browser.getVersion")], ["cookies of .invalid", ask("Network.getCookies", { urls: ["https://ownmcp.invalid/"] }, sessionId)], ["cookies of the site", ask("Network.getCookies", { urls: [`${origin}/`] }, sessionId)], ["Page.getFrameTree", ask("Page.getFrameTree", {}, sessionId)], ["Runtime.evaluate", ask("Runtime.evaluate", { expression: "1" }, sessionId)]];
    return Object.fromEntries(await Promise.all(q.map(async ([k, p]) => { const a = await p; return [k, a === undefined ? "none" : a.v.error ? `error ${a.v.error.message}` : k.startsWith("cookies") ? `${a.ms} ms, ${a.v.result.cookies.length} cookies` : a.ms]; })));
  };
  const n = `${scope}-${round}`; const post = (p: string, ms: number) => ask("Runtime.evaluate", { expression: `fetch("${p}?n=${n}", { method: "POST", body: "x", signal: AbortSignal.timeout(${ms}) }).then((r) => "answer " + r.status, (e) => "lost " + e.name)`, awaitPromise: true, returnByValue: true }, sessionId, ms + 4000);
  const held = hold(pids, true);
  let writing: Promise<any> | undefined;
  if (scope === "network") writing = post("/send", 6000); else if (scope === "slow") writing = post("/silent", 6000);
  const frozen = await questions();
  const wrote = (await writing)?.v?.result?.result?.value; const before = got.filter((x) => x === n).length;
  await Bun.sleep(2000); hold(pids, false); await Bun.sleep(4000);
  const thawed = await questions();
  console.log(`RESULT ${process.platform} ${scope} #${round} ${JSON.stringify({ stopped: held, frozen, ...(writing ? { wrote, arrivedBefore: before, arrivedAfter: got.filter((x) => x === n).length } : {}), thawed })}`);
  await ask("Browser.close", {}, undefined, 5000); ws.close(); await Bun.sleep(1000); try { chrome.kill("SIGKILL"); } catch {}
};
for (let round = 1; round <= 3; round++) for (const scope of ["none", "slow", "main", "network", "page"]) try { await session(round, scope); } catch (e) { console.log(`RESULT ${process.platform} ${scope} #${round} ERROR ${String((e as Error).stack ?? e).slice(0, 600)}`); }
console.log("DONE"); process.exit(0);
