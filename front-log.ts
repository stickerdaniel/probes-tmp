import { dlopen, FFIType, ptr } from "bun:ffi";

const user = dlopen("user32.dll", {
  CloseDesktop: { args: [FFIType.u64], returns: FFIType.i32 },
  FindWindowExW: { args: [FFIType.u64, FFIType.u64, FFIType.ptr, FFIType.ptr], returns: FFIType.u64 },
  GetClassNameW: { args: [FFIType.u64, FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
  GetForegroundWindow: { args: [], returns: FFIType.u64 },
  GetLastInputInfo: { args: [FFIType.ptr], returns: FFIType.i32 },
  GetThreadDesktop: { args: [FFIType.u32], returns: FFIType.u64 },
  GetUserObjectInformationW: { args: [FFIType.u64, FFIType.i32, FFIType.ptr, FFIType.u32, FFIType.ptr], returns: FFIType.i32 },
  GetWindowTextW: { args: [FFIType.u64, FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
  GetWindowThreadProcessId: { args: [FFIType.u64, FFIType.ptr], returns: FFIType.u32 },
  IsIconic: { args: [FFIType.u64], returns: FFIType.i32 },
  IsWindowVisible: { args: [FFIType.u64], returns: FFIType.i32 },
  OpenInputDesktop: { args: [FFIType.u32, FFIType.i32, FFIType.u32], returns: FFIType.u64 },
  SystemParametersInfoW: { args: [FFIType.u32, FFIType.u32, FFIType.ptr, FFIType.u32], returns: FFIType.i32 },
}).symbols;

const kernel = dlopen("kernel32.dll", {
  CloseHandle: { args: [FFIType.u64], returns: FFIType.i32 },
  GetCurrentThreadId: { args: [], returns: FFIType.u32 },
  GetTickCount: { args: [], returns: FFIType.u32 },
  OpenProcess: { args: [FFIType.u32, FFIType.i32, FFIType.u32], returns: FFIType.u64 },
  QueryFullProcessImageNameW: { args: [FFIType.u64, FFIType.u32, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
}).symbols;

const textOf = (read: (buffer: Uint16Array) => number) => {
  const buffer = new Uint16Array(512);
  return String.fromCharCode(...buffer.subarray(0, read(buffer)));
};

const processOf = (pid: number) => {
  const handle = kernel.OpenProcess(0x1000, 0, pid);
  if (BigInt(handle) === 0n) return "?";
  const size = Uint32Array.of(512);
  const name = textOf((buffer) => (kernel.QueryFullProcessImageNameW(handle, 0, ptr(buffer), ptr(size)) ? (size[0] ?? 0) : 0));
  kernel.CloseHandle(handle);
  return name.split("\\").at(-1) ?? "?";
};

const describe = (window: bigint) => {
  const owner = Uint32Array.of(0);
  user.GetWindowThreadProcessId(window, ptr(owner));
  const pid = owner[0] ?? 0;
  const title = textOf((buffer) => user.GetWindowTextW(window, ptr(buffer), buffer.length)).slice(0, 40);
  return `${window} "${title}" ${textOf((buffer) => user.GetClassNameW(window, ptr(buffer), buffer.length))} ${processOf(pid)}:${pid} ${user.IsIconic(window) ? "minimized" : "restored"}`;
};

const desktopName = (desktop: bigint) => {
  if (desktop === 0n) return "none";
  const bytes = Uint32Array.of(0);
  return textOf((buffer) => (user.GetUserObjectInformationW(desktop, 2, ptr(buffer), buffer.byteLength, ptr(bytes)) ? Math.max(0, (bytes[0] ?? 0) / 2 - 1) : 0));
};

const inputDesktop = () => {
  const desktop = BigInt(user.OpenInputDesktop(0, 0, 1));
  const name = desktopName(desktop);
  if (desktop !== 0n) user.CloseDesktop(desktop);
  return name;
};

export const frontLog = (label: string) => {
  try {
    const front = BigInt(user.GetForegroundWindow());
    const input = Uint32Array.of(8, 0);
    user.GetLastInputInfo(ptr(input));
    const lock = Uint32Array.of(0);
    user.SystemParametersInfoW(0x2000, 0, ptr(lock), 0);
    const windows: Array<string> = [];
    for (let window = BigInt(user.FindWindowExW(0n, 0n, null, null)); window !== 0n; window = BigInt(user.FindWindowExW(0n, window, null, null))) if (user.IsWindowVisible(window)) windows.push(describe(window));
    console.log(`FRONT ${new Date().toISOString()} ${label} | front ${front === 0n ? "none" : describe(front)} | input desktop ${inputDesktop()}, own ${desktopName(BigInt(user.GetThreadDesktop(kernel.GetCurrentThreadId())))}, last input ${kernel.GetTickCount() - (input[1] ?? 0)} ms ago, lock ${lock[0]} ms`);
    for (const [place, window] of windows.slice(0, 12).entries()) console.log(`FRONT   z${place} ${window}`);
  } catch (error) {
    console.log(`FRONT ${label} failed: ${String(error)}`);
  }
};

export const frontLater = (label: string, delays: ReadonlyArray<number>) => {
  for (const delay of delays) setTimeout(() => frontLog(`${label} +${delay} ms`), delay);
};

if (process.argv[2] === "now") frontLog(process.argv[3] ?? "now");
