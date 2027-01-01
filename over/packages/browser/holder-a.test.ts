import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { expect, test } from "bun:test";
import { copyFileSync, renameSync } from "node:fs";
import path from "node:path";
import { Effect, Exit, Redacted } from "effect";
import type { Generation } from "./supervisor.ts";
import { signInWindows } from "./sign-in-window.ts";
import { run, standIn, standInExecutable, withData } from "./test/support.ts";

const rounds = 10;
const page = { site: "https://school.example", address: "https://school.example/admin/tool/mobile/launch.php?passport=own", scheme: "site" };
const key = "app://token=invented-key";
const frame = (code: number, headers: ReadonlyArray<object>) => JSON.stringify({ method: "Fetch.requestPaused", params: { requestId: "key", request: { url: page.address, method: "GET", headers: {} }, frameId: "frame", resourceType: "Document", responseStatusCode: code, responseHeaders: headers } });
const frames = [[frame(302, [{ name: "location", value: key }])], [frame(503, [])]];

const wide = (text: string) => Buffer.from(`${text}\0`, "utf16le");

const windows = () => {
  const kernel = dlopen("kernel32.dll", {
    OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
    CloseHandle: { args: [T.u64], returns: T.i32 },
    WaitForSingleObject: { args: [T.u64, T.u32], returns: T.u32 },
    K32EnumProcesses: { args: [T.ptr, T.u32, T.ptr], returns: T.i32 },
    QueryFullProcessImageNameW: { args: [T.u64, T.u32, T.ptr, T.ptr], returns: T.i32 },
  }).symbols;
  const manager = dlopen("rstrtmgr.dll", {
    RmStartSession: { args: [T.ptr, T.u32, T.ptr], returns: T.u32 },
    RmRegisterResources: { args: [T.u32, T.u32, T.ptr, T.u32, T.ptr, T.u32, T.ptr], returns: T.u32 },
    RmGetList: { args: [T.u32, T.ptr, T.ptr, T.ptr, T.ptr], returns: T.u32 },
    RmEndSession: { args: [T.u32], returns: T.u32 },
  }).symbols;
  const open = (pid: number) => BigInt(kernel.OpenProcess(0x00101000, 0, pid));
  const imageOf = (handle: bigint) => {
    const text = Buffer.alloc(2048);
    const size = Uint32Array.of(1024);
    return kernel.QueryFullProcessImageNameW(handle, 0, ptr(text), ptr(size)) ? text.subarray(0, (size[0] ?? 0) * 2).toString("utf16le") : "";
  };
  const all = () => {
    const pids = new Uint32Array(8192);
    const used = Uint32Array.of(0);
    kernel.K32EnumProcesses(ptr(pids), pids.byteLength, ptr(used));
    return [...pids.subarray(0, (used[0] ?? 0) / 4)];
  };
  const of = (file: string) =>
    all().flatMap((pid) => {
      const handle = open(pid);
      if (handle === 0n) return [];
      if (imageOf(handle).toLowerCase().endsWith(file.slice(3).toLowerCase())) return [{ pid, handle }];
      kernel.CloseHandle(handle);
      return [];
    });
  const runs = (handle: bigint) => kernel.WaitForSingleObject(handle, 0) === 258;
  const holders = (file: string) => {
    const session = Uint32Array.of(0);
    const name = Buffer.alloc(128);
    const started = manager.RmStartSession(ptr(session), 0, ptr(name));
    if (started !== 0) return `no session ${started}`;
    const id = session[0] ?? 0;
    const text = wide(file);
    const files = BigUint64Array.of(BigInt(ptr(text)));
    manager.RmRegisterResources(id, 1, ptr(files), 0, null, 0, null);
    const [needed, count, reasons] = [Uint32Array.of(0), Uint32Array.of(8), Uint32Array.of(0)];
    const size = 12 + 512 + 128 + 16;
    const infos = Buffer.alloc(size * 8);
    const code = manager.RmGetList(id, ptr(needed), ptr(count), ptr(infos), ptr(reasons));
    manager.RmEndSession(id);
    return `code ${code} ${JSON.stringify(Array.from({ length: count[0] ?? 0 }, (_, at) => [infos.readUInt32LE(at * size), infos.subarray(at * size + 12, at * size + 524).toString("utf16le").split("\0")[0]]))}`;
  };
  return { of, runs, holders, close: (handle: bigint) => void kernel.CloseHandle(handle) };
};

test.skipIf(process.platform !== "win32")("who holds the program after an attempt", async () => {
  const api = windows();
  const short = (file: string) => file.slice(3);
  await withData(async (data) => {
    const executable = standInExecutable(data, "obedient");
    const spare = path.join(data, "spare.exe");
    copyFileSync(executable, spare);
    const seen = [];
    for (let round = 0; round < rounds; round += 1) {
      const opened: Array<{ readonly pid: number; readonly handle: bigint }> = [];
      let inside = "";
      const instrument = (chrome: Generation) =>
        Effect.gen(function* () {
          const scope = yield* Effect.scope;
          const says = Effect.gen(function* () {
            yield* Effect.sleep("150 millis");
            opened.push(...api.of(executable));
            inside = `${opened.length} open, leader ${opened.some(({ pid }) => pid === chrome.pid)}, running ${opened.filter(({ handle }) => api.runs(handle)).length}`;
            yield* Effect.ignore(chrome.call("Stand.says", { frames: frames[round % 2] ?? [], filler: 0 }));
          });
          return { ...chrome, call: (method, params, sessionId, within) => Effect.tap(chrome.call(method, params, sessionId, within), () => (method === "Target.createTarget" ? Effect.forkIn(says, scope) : Effect.void)) } satisfies Generation;
        });
      const exit = await run(Effect.exit(signInWindows(data).signIn({ executable, admission: Effect.void, page, instrument })));
      const ended = performance.now();
      const stillRuns = opened.filter(({ handle }) => api.runs(handle)).map(({ pid }) => pid);
      for (const { handle } of opened) api.close(handle);
      const listed = api.of(executable).map(({ pid, handle }) => [pid, api.runs(handle), api.close(handle)].slice(0, 2));
      const asked = performance.now() - ended;
      const outcome = Exit.isSuccess(exit) ? Redacted.value(exit.value) === key : "refused";
      let replaced = "";
      let firstCode = "";
      if (round % 3 === 2) {
        const built = Bun.spawnSync([process.execPath, "build", "--compile", standIn, "--outfile", executable.slice(0, -4)], { stdout: "ignore", stderr: "pipe" });
        replaced = `build ${built.exitCode} ${built.stderr.toString().trim().split("\n").at(-1)}`;
        if (built.exitCode !== 0) replaced += ` HELD BY ${api.holders(executable)} running ${api.of(executable).length}`;
      } else {
        for (const until = ended + 20_000; performance.now() < until; await Bun.sleep(5)) {
          try {
            copyFileSync(spare, `${executable}.new`);
            renameSync(`${executable}.new`, executable);
            break;
          } catch (error) {
            firstCode ||= `${error instanceof Error && "code" in error ? String(error.code) : "?"} HELD BY ${api.holders(executable)} running ${api.of(executable).length}`;
          }
        }
        replaced = `replaced after ${Math.round(performance.now() - ended)} ms`;
      }
      seen.push({ round, outcome, inside, stillRuns, listed, askedWithinMs: Math.round(asked), firstCode, replaced });
      console.log("PROBE", JSON.stringify(seen.at(-1)));
    }
    const child = Bun.spawn([executable, "--remote-debugging-io-pipes=0,0"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    await Bun.sleep(700);
    const live = api.of(executable);
    const first = live.filter(({ handle }) => api.runs(handle)).length;
    const over = Bun.spawnSync([process.execPath, "build", "--compile", standIn, "--outfile", executable.slice(0, -4)], { stdout: "ignore", stderr: "pipe" });
    console.log("CONTROL", JSON.stringify({ first, build: `${over.exitCode} ${over.stderr.toString().trim().split("\n").at(-1)}`, holders: api.holders(executable), file: short(executable) }));
    child.kill();
    await child.exited;
    expect(first).toBeGreaterThan(0);
    expect(seen.filter(({ stillRuns }) => stillRuns.length > 0)).toEqual([]);
  });
}, 180_000);
