import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { locate } from "../locator.ts";
import { processTable, type Row } from "../processes.ts";

const kernel = dlopen("kernel32.dll", {
  OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.ptr },
  CloseHandle: { args: [T.ptr], returns: T.i32 },
  GetExitCodeProcess: { args: [T.ptr, T.ptr], returns: T.i32 },
  GetLastError: { args: [], returns: T.u32 },
}).symbols;

const state = (pid: number) => {
  const handle = kernel.OpenProcess(0x1000, 0, pid);
  if (!handle) return `open-failed:${kernel.GetLastError()}`;
  try {
    const code = Uint32Array.of(0);
    kernel.GetExitCodeProcess(handle, ptr(code));
    return code[0] === 259 ? "running" : `exited:${code[0]}`;
  } finally {
    kernel.CloseHandle(handle);
  }
};

const { executable } = await Effect.runPromise(locate);
const seen = new Map<string, { first: number; event: string; cycle: number; parent: number | undefined; parentArgs: string; states: Array<string>; laterReadable: boolean; goneAt: number | undefined }>();
const key = (row: Row) => `${row.pid}@${row.created}`;
let scans = 0;
let scanMs = 0;

const scanFor = async (cycle: number, event: string, since: number, durationMs: number) => {
  const until = Date.now() + durationMs;
  while (Date.now() < until) {
    const started = Date.now();
    const rows = await Effect.runPromise(processTable("win32"));
    scans++;
    scanMs += Date.now() - started;
    const present = new Set(rows.map(key));
    for (const [id, entry] of seen) if (entry.goneAt === undefined && !present.has(id)) entry.goneAt = Date.now() - entry.first;
    for (const row of rows) {
      if (!/chrome/i.test(row.name ?? "")) continue;
      const entry = seen.get(key(row));
      if (row.args === undefined) {
        const parent = rows.find((candidate) => candidate.pid === row.parent);
        if (entry === undefined) seen.set(key(row), { first: Date.now(), event: `${event}+${started - since}ms`, cycle, parent: row.parent, parentArgs: (parent?.args ?? ["<none>"]).slice(1).filter((arg) => /type=|user-data-dir/.test(arg)).join(" "), states: [state(row.pid)], laterReadable: false, goneAt: undefined });
        else entry.states.push(state(row.pid));
      } else if (entry !== undefined) entry.laterReadable = true;
    }
  }
};

for (let cycle = 0; cycle < 16; cycle++) {
  const profile = path.join(mkdtempSync(path.join(tmpdir(), "probe-")), "profile");
  const started = Date.now();
  const chrome = Bun.spawn([executable, `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--no-startup-window", "--disable-background-networking"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  await scanFor(cycle, "start", started, 6000);
  const stopping = Date.now();
  if (cycle % 2 === 0) Bun.spawnSync(["taskkill.exe", "/T", "/F", "/PID", String(chrome.pid)], { stdout: "ignore", stderr: "ignore" });
  else chrome.kill();
  await scanFor(cycle, cycle % 2 === 0 ? "taskkill-tree" : "kill-leader", stopping, 5000);
}
await scanFor(99, "idle", Date.now(), 4000);
console.log(JSON.stringify({ scans, meanScanMs: Math.round(scanMs / scans) }));
for (const [id, entry] of seen) console.log(JSON.stringify({ id, ...entry, states: [...new Set(entry.states)] }));
