import { dlopen, FFIType as T, ptr } from "bun:ffi";
import fs from "node:fs";

const home = "C:\\front";
const dumpHome = "D:\\a\\front-dumps";
fs.mkdirSync(dumpHome, { recursive: true });
const kernel = dlopen("kernel32.dll", {
  CloseHandle: { args: [T.u64], returns: T.i32 },
  CreateFileW: { args: [T.ptr, T.u32, T.u32, T.u64, T.u32, T.u32, T.u64], returns: T.u64 },
  GetLastError: { args: [], returns: T.u32 },
  OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
  ReadProcessMemory: { args: [T.u64, T.u64, T.ptr, T.u64, T.u64], returns: T.i32 },
  WaitForSingleObject: { args: [T.u64, T.u32], returns: T.u32 },
}).symbols;
const debug = dlopen("dbghelp.dll", { MiniDumpWriteDump: { args: [T.u64, T.u32, T.u64, T.u32, T.u64, T.u64, T.u64], returns: T.i32 } }).symbols;

const say = (row: object) => {
  const line = JSON.stringify(row);
  console.log(line);
  fs.appendFileSync(`${home}\\stalls.jsonl`, `${line}\n`);
};

const dumped = (process: bigint, pid: number, name: string) => {
  const started = Date.now();
  const file = kernel.CreateFileW(ptr(Buffer.from(`${dumpHome}\\${name}\0`, "utf16le")), 0x40000000, 0, 0n, 2, 0, 0n);
  const done = debug.MiniDumpWriteDump(process, pid, file, 0x1164, 0n, 0n, 0n);
  const error = done ? 0 : kernel.GetLastError();
  kernel.CloseHandle(file);
  return { name, at: started, ms: Date.now() - started, error };
};

const busiest = async () => {
  const script = `$q = { $h = @{}; Get-CimInstance Win32_Process | ForEach-Object { $h[$_.ProcessId] = @($_.Name, [double]$_.KernelModeTime + [double]$_.UserModeTime, [double]$_.ReadTransferCount, [double]$_.WriteTransferCount) }; $h }; $a = & $q; Start-Sleep -Milliseconds 1500; $b = & $q; $b.Keys | ForEach-Object { $was = $a[$_]; $is = $b[$_]; if ($was) { [pscustomobject]@{ pid = $_; name = $is[0]; cpuMs = ($is[1] - $was[1]) / 10000; readKb = [math]::Round(($is[2] - $was[2]) / 1024); writeKb = [math]::Round(($is[3] - $was[3]) / 1024) } } else { [pscustomobject]@{ pid = $_; name = $is[0]; cpuMs = -1; readKb = 0; writeKb = 0 } } } | Sort-Object cpuMs -Descending | Select-Object -First 12 | ConvertTo-Json -Compress`;
  const child = Bun.spawn(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], { stdout: "pipe", stderr: "ignore" });
  const text = await child.stdout.text();
  try {
    return JSON.parse(text);
  } catch {
    return text.slice(0, 300);
  }
};

type Engine = { readonly pid: number; readonly address: bigint; readonly process: bigint; standing: { readonly from: number; readonly call: string; readonly callAt: number; readonly dumps: Array<object>; longest: number } | undefined };

const engines = new Map<string, Engine | undefined>();
const memory = Buffer.alloc(4096);
const decoder = new TextDecoder();

const seen = () => {
  for (const name of fs.readdirSync(home)) {
    if (!/^engine-[\d-]+\.jsonl$/.test(name) || engines.has(name)) continue;
    const [first = ""] = fs.readFileSync(`${home}\\${name}`, "utf8").split("\n");
    if (first === "") continue;
    const { pid, address } = JSON.parse(first);
    const process = kernel.OpenProcess(0x1fffff, 0, pid);
    engines.set(name, process === 0n ? undefined : { pid, address: BigInt(address), process, standing: undefined });
  }
};

const ended = (engine: Engine, now: number, how: string) => {
  if (engine.standing === undefined) return;
  const { from, dumps, call, callAt } = engine.standing;
  say({ kind: "stall", pid: engine.pid, from, ms: now - from, call, callAt, how, dumps });
  engine.standing = undefined;
};

const looked = (name: string, engine: Engine) => {
  const now = Date.now();
  if (kernel.WaitForSingleObject(engine.process, 0) === 0) {
    ended(engine, now, "the engine ended");
    kernel.CloseHandle(engine.process);
    engines.set(name, undefined);
    return;
  }
  if (!kernel.ReadProcessMemory(engine.process, engine.address, ptr(memory), 4096n, 0n)) return;
  const beat = memory.readDoubleLE(8);
  const gap = now - beat;
  if (engine.standing !== undefined && beat !== engine.standing.from) ended(engine, beat, "the engine went on");
  if (gap < 700) return;
  const inside = memory.readUInt32LE(16) === 1;
  const call = inside ? decoder.decode(memory.subarray(64, 64 + memory.readUInt32LE(20))) : `none, last ${decoder.decode(memory.subarray(1024, 1024 + memory.readUInt32LE(32)))}`;
  engine.standing ??= { from: beat, call, callAt: inside ? memory.readDoubleLE(24) : memory.readDoubleLE(40), dumps: [], longest: 0 };
  const { dumps, from } = engine.standing;
  if ((gap > 1_500 && dumps.length === 0) || (gap > 4_000 && dumps.length === 1) || (gap > 9_000 && dumps.length === 2)) {
    if (dumps.length === 0) void busiest().then((processes) => say({ kind: "busiest", pid: engine.pid, from, processes }));
    dumps.push({ gap, call, ...dumped(engine.process, engine.pid, `stall-${engine.pid}-${Math.round(from)}-${dumps.length + 1}.dmp`) });
  }
};

for (;;) {
  seen();
  for (const [name, engine] of engines) if (engine !== undefined) looked(name, engine);
  await Bun.sleep(50);
}
