import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { wide } from "./win.ts";

const kernel = dlopen("kernel32.dll", {
  AssignProcessToJobObject: { args: [T.u64, T.u64], returns: T.i32 },
  CloseHandle: { args: [T.u64], returns: T.i32 },
  CreateJobObjectW: { args: [T.ptr, T.ptr], returns: T.u64 },
  CreatePipe: { args: [T.ptr, T.ptr, T.ptr, T.u32], returns: T.i32 },
  CreateProcessW: { args: [T.ptr, T.ptr, T.ptr, T.ptr, T.i32, T.u32, T.ptr, T.ptr, T.ptr, T.ptr], returns: T.i32 },
  TerminateJobObject: { args: [T.u64, T.u32], returns: T.i32 },
  GetExitCodeProcess: { args: [T.u64, T.ptr], returns: T.i32 },
  GetLastError: { args: [], returns: T.u32 },
  IsProcessInJob: { args: [T.u64, T.u64, T.ptr], returns: T.i32 },
  OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
  PeekNamedPipe: { args: [T.u64, T.ptr, T.u32, T.ptr, T.ptr, T.ptr], returns: T.i32 },
  ReadFile: { args: [T.u64, T.ptr, T.u32, T.ptr, T.ptr], returns: T.i32 },
  SetHandleInformation: { args: [T.u64, T.u32, T.u32], returns: T.i32 },
  SetInformationJobObject: { args: [T.u64, T.u32, T.ptr, T.u32], returns: T.i32 },
  WriteFile: { args: [T.u64, T.ptr, T.u32, T.ptr, T.ptr], returns: T.i32 },
}).symbols;
const nt = dlopen("ntdll.dll", { NtResumeProcess: { args: [T.u64], returns: T.u32 } }).symbols;
const user = dlopen("user32.dll", { GetShellWindow: { args: [], returns: T.u64 }, GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 } }).symbols;
const advapi = dlopen("advapi32.dll", { OpenProcessToken: { args: [T.u64, T.u32, T.ptr], returns: T.i32 }, GetTokenInformation: { args: [T.u64, T.i32, T.ptr, T.u32, T.ptr], returns: T.i32 } }).symbols;

const cell = () => new BigUint64Array(1);
const must = (done: number | bigint, name: string) => { if (!done) throw new Error(`${name} ${kernel.GetLastError()}`); return BigInt(done); };

const pipe = (childReads: boolean) => {
  const security = Buffer.alloc(24);
  security.writeUInt32LE(24, 0);
  security.writeUInt32LE(1, 16);
  const [read, write] = [cell(), cell()];
  must(kernel.CreatePipe(ptr(read), ptr(write), ptr(security), 65536), "CreatePipe");
  const [child, own] = childReads ? [read[0]!, write[0]!] : [write[0]!, read[0]!];
  must(kernel.SetHandleInformation(own, 1, 0), "SetHandleInformation");
  return { child, own };
};

export const underCodexJob = (line: string) => {
  const job = must(kernel.CreateJobObjectW(null, null), "CreateJobObjectW");
  const limits = Buffer.alloc(144);
  limits.writeUInt32LE(0x2000, 16);
  must(kernel.SetInformationJobObject(job, 9, ptr(limits), 144), "SetInformationJobObject");
  const [input, output, errors] = [pipe(true), pipe(false), pipe(false)];
  const startup = Buffer.alloc(104);
  startup.writeUInt32LE(104, 0);
  startup.writeUInt32LE(0x100, 60);
  [input, output, errors].forEach(({ child }, index) => startup.writeBigUInt64LE(child, 80 + index * 8));
  const info = Buffer.alloc(24);
  const command = wide(line);
  must(kernel.CreateProcessW(null, ptr(command), null, null, 1, 0x0800_0000 | 0x4, null, null, ptr(startup), ptr(info)), "CreateProcessW");
  for (const { child } of [input, output, errors]) kernel.CloseHandle(child);
  const process = info.readBigUInt64LE(0);
  must(kernel.AssignProcessToJobObject(job, process), "AssignProcessToJobObject");
  const resumed = nt.NtResumeProcess(process);
  if (resumed !== 0) throw new Error(`NtResumeProcess ${resumed}`);
  const read = ({ own }: { own: bigint }) => {
    let text = "";
    for (;;) {
      const waiting = new Uint32Array(1);
      if (!kernel.PeekNamedPipe(own, null, 0, null, ptr(waiting), null) || !waiting[0]) return text;
      const bytes = Buffer.alloc(waiting[0]);
      kernel.ReadFile(own, ptr(bytes), bytes.length, ptr(waiting), null);
      text += bytes.toString();
    }
  };
  return {
    job,
    pid: info.readUInt32LE(16),
    write: (text: string) => { const bytes = Buffer.from(text); kernel.WriteFile(input.own, ptr(bytes), bytes.length, ptr(new Uint32Array(1)), null); },
    output: () => read(output),
    errors: () => read(errors),
    code: () => { const code = new Uint32Array(1); kernel.GetExitCodeProcess(process, ptr(code)); return code[0] === 259 ? "runs" : code[0]; },
    terminateJob: () => kernel.TerminateJobObject(job, 1),
    closeJob: () => kernel.CloseHandle(job),
  };
};

export const inJob = (pid: number, job: bigint) => {
  const process = kernel.OpenProcess(0x1000, 0, pid);
  if (!process) return "gone";
  const inside = new Uint32Array(1);
  const asked = kernel.IsProcessInJob(process, job, ptr(inside));
  kernel.CloseHandle(process);
  return asked ? inside[0] === 1 : `error ${kernel.GetLastError()}`;
};

export const tokenOf = (pid: number) => {
  const process = kernel.OpenProcess(0x1000, 0, pid);
  const token = cell();
  if (!process || !advapi.OpenProcessToken(process, 8, ptr(token))) return "unreadable";
  const read = (kind: number) => { const bytes = Buffer.alloc(256); const size = new Uint32Array(1); advapi.GetTokenInformation(token[0]!, kind, ptr(bytes), 256, ptr(size)); return bytes.subarray(0, size[0]); };
  const sid = (bytes: Buffer) => { const at = 16; const count = bytes[at + 1] ?? 0; return `S-1-${bytes[at + 7]}-${Array.from({ length: count }, (_, index) => bytes.readUInt32LE(at + 8 + index * 4)).join("-")}`; };
  const seen = { user: sid(read(1)), elevated: read(20).readUInt32LE(0), elevationType: read(18).readUInt32LE(0), integrity: sid(read(25)), session: read(12).readUInt32LE(0) };
  kernel.CloseHandle(token[0]!);
  kernel.CloseHandle(process);
  return seen;
};

export const shellPid = () => {
  const window = user.GetShellWindow();
  if (!window) return undefined;
  const pid = new Uint32Array(1);
  user.GetWindowThreadProcessId(window, ptr(pid));
  return pid[0];
};

export type Process = { readonly pid: number; readonly parent: number; readonly image: string };

export const processes = (): Process[] => {
  const seen = Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId),$($_.ParentProcessId),$($_.Name)\" }"], { windowsHide: true }).stdout.toString();
  return seen.trim().split(/\r?\n/u).map((line) => { const [pid, parent, image = ""] = line.split(","); return { pid: Number(pid), parent: Number(parent), image }; });
};

export const familyOfApp = (all: readonly Process[]) => {
  const family = new Set(all.filter(({ image }) => /^ownmcp/u.test(image)).map(({ pid }) => pid));
  for (let grown = true; grown; ) {
    grown = false;
    for (const { pid, parent } of all) if (family.has(parent) && !family.has(pid)) { family.add(pid); grown = true; }
  }
  return all.filter(({ pid }) => family.has(pid));
};
