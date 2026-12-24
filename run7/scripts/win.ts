import { dlopen, FFIType as T, ptr } from "bun:ffi";

export const user = dlopen("user32.dll", {
  ClientToScreen: { args: [T.u64, T.ptr], returns: T.i32 },
  CreateSyntheticPointerDevice: { args: [T.i32, T.u32, T.i32], returns: T.u64 },
  CreateWindowExW: { args: [T.u32, T.ptr, T.ptr, T.u32, T.i32, T.i32, T.i32, T.i32, T.u64, T.u64, T.u64, T.u64], returns: T.u64 },
  DispatchMessageW: { args: [T.ptr], returns: T.i64 },
  GetForegroundWindow: { args: [], returns: T.u64 },
  GetSystemMetrics: { args: [T.i32], returns: T.i32 },
  GetWindowRect: { args: [T.u64, T.ptr], returns: T.i32 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  InitializeTouchInjection: { args: [T.u32, T.u32], returns: T.i32 },
  InjectSyntheticPointerInput: { args: [T.u64, T.ptr, T.u32], returns: T.i32 },
  InjectTouchInput: { args: [T.u32, T.ptr], returns: T.i32 },
  PeekMessageW: { args: [T.ptr, T.u64, T.u32, T.u32, T.u32], returns: T.i32 },
  SendInput: { args: [T.u32, T.ptr, T.i32], returns: T.u32 },
  SetCursorPos: { args: [T.i32, T.i32], returns: T.i32 },
  SetForegroundWindow: { args: [T.u64], returns: T.i32 },
  SetWindowPos: { args: [T.u64, T.i64, T.i32, T.i32, T.i32, T.i32, T.u32], returns: T.i32 },
  SystemParametersInfoW: { args: [T.u32, T.u32, T.ptr, T.u32], returns: T.i32 },
  WindowFromPoint: { args: [T.u64], returns: T.u64 },
  GetAncestor: { args: [T.u64, T.u32], returns: T.u64 },
}).symbols;

const kernel = dlopen("kernel32.dll", { GetLastError: { args: [], returns: T.u32 } }).symbols;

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

const [touch, pen, noFeedback] = [2, 3, 3];
const [hover, down, stay, lift] = [0x20002, 0x10006, 0x20006, 0x40000];

const contact = (kind: number, x: number, y: number, flags: number) => {
  const info = new DataView(new ArrayBuffer(144));
  info.setUint32(0, kind, true);
  info.setUint32(12, flags, true);
  info.setInt32(32, x, true);
  info.setInt32(36, y, true);
  if (kind === pen) {
    info.setUint32(100, 1, true);
    info.setUint32(104, 512, true);
    return info;
  }
  info.setUint32(100, 7, true);
  [x - 2, y - 2, x + 2, y + 2].forEach((edge, index) => info.setInt32(104 + index * 4, edge, true));
  info.setUint32(136, 90, true);
  info.setUint32(140, 512, true);
  return info;
};

export const tap = async (name: "touch" | "pen", x: number, y: number) => {
  const kind = name === "pen" ? pen : touch;
  const calls: Array<{ readonly call: string; readonly ok: boolean; readonly error: number }> = [];
  const noted = (call: string, ok: boolean) => {
    calls.push({ call, ok, error: ok ? 0 : kernel.GetLastError() });
    return ok;
  };
  const steps = [...(kind === pen ? [hover] : []), down, stay, stay, stay, lift];
  const device = user.CreateSyntheticPointerDevice(kind, 1, noFeedback);
  if (noted("CreateSyntheticPointerDevice", device !== 0n)) {
    for (const flags of steps) {
      const typed = new Uint8Array(152);
      new DataView(typed.buffer).setUint32(0, kind, true);
      typed.set(new Uint8Array(contact(kind, x, y, flags).buffer), 8);
      if (!noted("InjectSyntheticPointerInput", user.InjectSyntheticPointerInput(device, ptr(typed), 1) !== 0)) break;
      await Bun.sleep(25);
    }
  } else if (kind === touch && noted("InitializeTouchInjection", user.InitializeTouchInjection(1, noFeedback) !== 0)) {
    for (const flags of steps) {
      if (!noted("InjectTouchInput", user.InjectTouchInput(1, ptr(contact(kind, x, y, flags))) !== 0)) break;
      await Bun.sleep(25);
    }
  }
  await Bun.sleep(100);
  return calls;
};
