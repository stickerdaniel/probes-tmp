import { dlopen, FFIType as T, ptr } from "bun:ffi";

export const kernel = dlopen("kernel32.dll", {
  CreateProcessW: { args: [T.ptr, T.ptr, T.ptr, T.ptr, T.i32, T.u32, T.ptr, T.ptr, T.ptr, T.ptr], returns: T.i32 },
  OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
  OpenThread: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
  CloseHandle: { args: [T.u64], returns: T.i32 },
  WaitForSingleObject: { args: [T.u64, T.u32], returns: T.u32 },
  GetExitCodeProcess: { args: [T.u64, T.ptr], returns: T.i32 },
  GetLastError: { args: [], returns: T.u32 },
}).symbols;
const user = dlopen("user32.dll", {
  FindWindowExW: { args: [T.u64, T.u64, T.ptr, T.ptr], returns: T.u64 },
  IsWindowVisible: { args: [T.u64], returns: T.i32 },
  PostMessageW: { args: [T.u64, T.u32, T.u64, T.u64], returns: T.i32 },
  GetClassNameW: { args: [T.u64, T.ptr, T.i32], returns: T.i32 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  GetWindowTextW: { args: [T.u64, T.ptr, T.i32], returns: T.i32 },
}).symbols;
const nt = dlopen("ntdll.dll", { NtQuerySystemInformation: { args: [T.u32, T.ptr, T.u32, T.ptr], returns: T.u32 }, RtlAdjustPrivilege: { args: [T.u32, T.i32, T.i32, T.ptr], returns: T.u32 } }).symbols;
nt.RtlAdjustPrivilege(20, 1, 0, ptr(new Uint8Array(8)));

export const wide = (text: string) => Buffer.from(`${text}\0`, "utf16le");

export const handleTable = () => {
  for (let size = 16 * 1024 * 1024; ; size *= 2) {
    const buffer = Buffer.alloc(size);
    const status = nt.NtQuerySystemInformation(64, ptr(buffer), size, null);
    if (status === 0xc0000004) continue;
    if (status !== 0) throw new Error(`NtQuerySystemInformation ${status.toString(16)}`);
    return Array.from({ length: Number(buffer.readBigUInt64LE(0)) }, (_, index) => ({ object: buffer.readBigUInt64LE(16 + index * 40), pid: Number(buffer.readBigUInt64LE(24 + index * 40)), handle: buffer.readBigUInt64LE(32 + index * 40) }));
  }
};

export const consoleWindows = () => {
  const found: string[] = [];
  for (const name of ["ConsoleWindowClass", "CASCADIA_HOSTING_WINDOW_CLASS"]) {
    const type = wide(name);
    let last = 0n;
    for (;;) {
      last = BigInt(user.FindWindowExW(0n, last, ptr(type), null));
      if (last === 0n) break;
      const title = new Uint16Array(256);
      const length = user.GetWindowTextW(last, ptr(title), 256);
      if (user.IsWindowVisible(last)) found.push(`${last} ${name} "${Buffer.from(title.buffer, 0, length * 2).toString("utf16le")}"`);
    }
  }
  return found;
};

export const closeWindow = (seen: string) => user.PostMessageW(BigInt(seen.split(" ")[0] ?? "0"), 0x10, 0n, 0n) !== 0;

export const startBare = (executable: string, args: readonly string[], creation: number, nullHandles: boolean, line?: string) => {
  const application = wide(executable);
  const command = wide(line ?? [executable, ...args].map((word) => `"${word}"`).join(" "));
  const startup = Buffer.alloc(104);
  startup.writeUInt32LE(104, 0);
  if (nullHandles) startup.writeUInt32LE(0x100, 60);
  const info = Buffer.alloc(24);
  if (!kernel.CreateProcessW(ptr(application), ptr(command), null, null, 0, creation, null, null, ptr(startup), ptr(info))) throw new Error(`CreateProcessW ${kernel.GetLastError()}`);
  return { process: info.readBigUInt64LE(0), pid: info.readUInt32LE(16) };
};

export const topWindows = () => {
  const found: { readonly window: string; readonly pid: number; readonly type: string; readonly title: string }[] = [];
  const text = (read: (into: Uint16Array) => number) => {
    const into = new Uint16Array(256);
    return Buffer.from(into.buffer, 0, read(into) * 2).toString("utf16le");
  };
  for (let last = BigInt(user.FindWindowExW(0n, 0n, null, null)); last !== 0n; last = BigInt(user.FindWindowExW(0n, last, null, null))) {
    if (!user.IsWindowVisible(last)) continue;
    const pid = new Uint32Array(1);
    user.GetWindowThreadProcessId(last, ptr(pid));
    found.push({ window: String(last), pid: pid[0] ?? 0, type: text((into) => user.GetClassNameW(last, ptr(into), 256)), title: text((into) => user.GetWindowTextW(last, ptr(into), 256)) });
  }
  return found;
};
