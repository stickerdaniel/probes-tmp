import { dlopen, FFIType as T, ptr } from "bun:ffi";

export const user = dlopen("user32.dll", {
  ClientToScreen: { args: [T.u64, T.ptr], returns: T.i32 },
  CreateWindowExW: { args: [T.u32, T.ptr, T.ptr, T.u32, T.i32, T.i32, T.i32, T.i32, T.u64, T.u64, T.u64, T.u64], returns: T.u64 },
  DispatchMessageW: { args: [T.ptr], returns: T.i64 },
  GetClassNameW: { args: [T.u64, T.ptr, T.i32], returns: T.i32 },
  GetForegroundWindow: { args: [], returns: T.u64 },
  GetGUIThreadInfo: { args: [T.u32, T.ptr], returns: T.i32 },
  GetSystemMetrics: { args: [T.i32], returns: T.i32 },
  GetWindowRect: { args: [T.u64, T.ptr], returns: T.i32 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  PeekMessageW: { args: [T.ptr, T.u64, T.u32, T.u32, T.u32], returns: T.i32 },
  SendInput: { args: [T.u32, T.ptr, T.i32], returns: T.u32 },
  SetCursorPos: { args: [T.i32, T.i32], returns: T.i32 },
  SetForegroundWindow: { args: [T.u64], returns: T.i32 },
  SetWindowPos: { args: [T.u64, T.i64, T.i32, T.i32, T.i32, T.i32, T.u32], returns: T.i32 },
  SystemParametersInfoW: { args: [T.u32, T.u32, T.ptr, T.u32], returns: T.i32 },
  WindowFromPoint: { args: [T.u64], returns: T.u64 },
  GetAncestor: { args: [T.u64, T.u32], returns: T.u64 },
}).symbols;

export const wide = (text: string) => Buffer.from(`${text}\0`, "utf16le");

export const ownerOf = (window: bigint) => {
  const pid = Uint32Array.of(0);
  user.GetWindowThreadProcessId(window, ptr(pid));
  return pid[0] ?? 0;
};

export const inFront = () => {
  const window = user.GetForegroundWindow();
  return { window, pid: window === 0n ? 0 : ownerOf(window) };
};

export const rectOf = (window: bigint) => {
  const rect = new Int32Array(4);
  user.GetWindowRect(window, ptr(rect));
  return [...rect];
};

export const clientOrigin = (window: bigint) => {
  const point = new Int32Array(2);
  user.ClientToScreen(window, ptr(point));
  return { x: point[0] ?? 0, y: point[1] ?? 0 };
};

export const topAt = (x: number, y: number) => ownerOf(user.GetAncestor(user.WindowFromPoint((BigInt(y) << 32n) | BigInt(x)), 2));

export const lockTimeout = () => {
  const value = Uint32Array.of(0);
  user.SystemParametersInfoW(0x2000, 0, ptr(value), 0);
  return value[0];
};

const inputSize = 40;

export const mouse = (flags: number, dx = 0, dy = 0) => {
  const input = new DataView(new ArrayBuffer(inputSize));
  input.setInt32(8, dx, true);
  input.setInt32(12, dy, true);
  input.setUint32(20, flags, true);
  if (user.SendInput(1, ptr(input), inputSize) !== 1) throw new Error("Windows took no input.");
};

export const key = (code: number, scan: number, up: boolean) => {
  const input = new DataView(new ArrayBuffer(inputSize));
  input.setUint32(0, 1, true);
  input.setUint16(8, code, true);
  input.setUint16(10, scan, true);
  input.setUint32(12, up ? 2 : 0, true);
  if (user.SendInput(1, ptr(input), inputSize) !== 1) throw new Error("Windows took no input.");
};

export const keyboardFocus = () => {
  const info = new DataView(new ArrayBuffer(72));
  info.setUint32(0, 72, true);
  user.GetGUIThreadInfo(0, ptr(info));
  const focus = info.getBigUint64(16, true);
  const name = new Uint16Array(128);
  const length = focus === 0n ? 0 : user.GetClassNameW(focus, ptr(name), name.length);
  return { at: Date.now(), front: inFront().pid, focus: String(focus), owner: focus === 0n ? 0 : ownerOf(focus), name: String.fromCharCode(...name.subarray(0, length)) };
};
