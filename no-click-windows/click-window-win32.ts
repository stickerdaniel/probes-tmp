import { dlopen, FFIType as T, JSCallback, ptr, toArrayBuffer } from "bun:ffi";
import { appendFileSync } from "node:fs";
import { shownWindows } from "./user-windows-win32.ts";

const user = dlopen("user32.dll", {
  CreateWindowExW: { args: [T.u32, T.ptr, T.ptr, T.u32, T.i32, T.i32, T.i32, T.i32, T.u64, T.u64, T.u64, T.u64], returns: T.u64 },
  DispatchMessageW: { args: [T.ptr], returns: T.i64 },
  EnumDesktopWindows: { args: [T.u64, T.ptr, T.i64], returns: T.i32 },
  EnumDesktopsW: { args: [T.u64, T.ptr, T.i64], returns: T.i32 },
  GetProcessWindowStation: { args: [], returns: T.u64 },
  IsIconic: { args: [T.u64], returns: T.i32 },
  IsWindowVisible: { args: [T.u64], returns: T.i32 },
  OpenDesktopW: { args: [T.ptr, T.u32, T.i32, T.u32], returns: T.u64 },
  GetThreadDesktop: { args: [T.u32], returns: T.u64 },
  GetUserObjectInformationW: { args: [T.u64, T.i32, T.ptr, T.u32, T.ptr], returns: T.i32 },
  GetForegroundWindow: { args: [], returns: T.u64 },
  GetWindowTextW: { args: [T.u64, T.ptr, T.i32], returns: T.i32 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  PeekMessageW: { args: [T.ptr, T.u64, T.u32, T.u32, T.u32], returns: T.i32 },
  SendInput: { args: [T.u32, T.ptr, T.i32], returns: T.u32 },
  SetCursorPos: { args: [T.i32, T.i32], returns: T.i32 },
  SetFocus: { args: [T.u64], returns: T.u64 },
  ShowWindow: { args: [T.u64, T.i32], returns: T.i32 },
  SetWindowPos: { args: [T.u64, T.i64, T.i32, T.i32, T.i32, T.i32, T.u32], returns: T.i32 },
}).symbols;

const kernel = dlopen("kernel32.dll", {
  CloseHandle: { args: [T.u64], returns: T.i32 },
  OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
  QueryFullProcessImageNameW: { args: [T.u64, T.u32, T.ptr, T.ptr], returns: T.i32 },
}).symbols;
const programOf = (pid: number) => {
  const handle = kernel.OpenProcess(0x1000, 0, pid);
  if (handle === 0n) return "?";
  const [text, length] = [new Uint16Array(512), Uint32Array.of(512)];
  const read = kernel.QueryFullProcessImageNameW(handle, 0, ptr(text), ptr(length));
  kernel.CloseHandle(handle);
  return read === 0 ? "?" : String.fromCharCode(...text.subarray(0, length[0])).split("\\").at(-1);
};

const [mode, ...given] = process.argv.slice(2);
const numbers = given.map(Number);
const wide = (text: string) => Buffer.from(`${text}\0`, "utf16le");

const send = (kind: number, fill: (view: DataView) => void) => {
  const input = new DataView(new ArrayBuffer(40));
  input.setUint32(0, kind, true);
  fill(input);
  if (user.SendInput(1, ptr(input), 40) !== 1) throw new Error("Windows took no input.");
};

if (mode === "type") {
  const [count = 0, delay = 25] = numbers;
  for (let index = 0; index < count; index++) {
    const key = "ASDFHGZXCV".charCodeAt(index % 10);
    for (const flags of [0, 2]) send(1, (view) => { view.setUint16(8, key, true); view.setUint32(12, flags, true); });
    Bun.sleepSync(delay);
  }
} else if (mode === "click") {
  const [x = 0, y = 0] = numbers;
  user.SetCursorPos(x, y);
  Bun.sleepSync(50);
  for (const flags of [2, 4]) { send(0, (view) => view.setUint32(20, flags, true)); Bun.sleepSync(30); }
} else if (mode === "windows") {
  console.log(JSON.stringify(shownWindows().map(({ number, owner, details }) => ({ number, owner, program: programOf(owner), minimized: user.IsIconic(BigInt(number)) !== 0, ...details() })).filter(({ width, height }) => width > 1 && height > 1)));
} else if (mode === "clear") {
  if (given[0] === "questions") Bun.spawnSync(["taskkill", "/F", "/IM", "OpenWith.exe"]);
  for (const { number, details } of shownWindows()) if (/hosted-compute-agent/.test(details().title)) user.ShowWindow(BigInt(number), 6);
} else if (mode === "raise") {
  for (const { number, owner } of shownWindows()) if (owner === numbers[0]) for (const above of [-1n, -2n]) user.SetWindowPos(BigInt(number), above, 0, 0, 0, 0, 0x0013);
} else if (mode === "hidden") {
  const names: Array<string> = [];
  const named = new JSCallback((name: number) => {
    const bytes = new Uint8Array(toArrayBuffer(name as any, 0, 128));
    const text = new TextDecoder("utf-16le").decode(bytes);
    names.push(text.slice(0, text.indexOf("\0")));
    return 1;
  }, { args: [T.ptr, T.i64], returns: T.i32 });
  user.EnumDesktopsW(user.GetProcessWindowStation(), named.ptr, 0n);
  const titles: Array<string> = [];
  const found = new JSCallback((window: bigint) => {
    if (!user.IsWindowVisible(window)) return 1;
    const text = new Uint16Array(128);
    titles.push(String.fromCharCode(...text.subarray(0, user.GetWindowTextW(window, ptr(text), text.length))));
    return 1;
  }, { args: [T.u64, T.i64], returns: T.i32 });
  for (const name of names.filter((one) => one.startsWith("ownmcp-"))) {
    const desktop = user.OpenDesktopW(ptr(wide(name)), 0, 0, 0x0041);
    if (desktop !== 0n) user.EnumDesktopWindows(desktop, found.ptr, 0n);
    else titles.push(`${name} does not open`);
  }
  console.log(JSON.stringify(titles));
} else if (mode === "watch") {
  let last = -1n;
  for (;;) {
    const window = user.GetForegroundWindow();
    if (window !== last) {
      last = window;
      const at = Date.now();
      const text = new Uint16Array(128);
      const length = user.GetWindowTextW(window, ptr(text), text.length);
      const pid = Uint32Array.of(0);
      user.GetWindowThreadProcessId(window, ptr(pid));
      process.stdout.write(`${at} ${window} pid=${pid[0]} ${String.fromCharCode(...text.subarray(0, length))}\n`);
    }
    await Bun.sleep(4);
  }
} else if (mode === "handler") {
  const [log = "", address = ""] = given;
  const thread = dlopen("kernel32.dll", { GetCurrentThreadId: { args: [], returns: T.u32 } }).symbols.GetCurrentThreadId();
  const name = new Uint16Array(128);
  user.GetUserObjectInformationW(user.GetThreadDesktop(thread), 2, ptr(name), name.byteLength, null);
  const desktop = String.fromCharCode(...name.subarray(0, name.indexOf(0)));
  appendFileSync(log, `desktop=${desktop.startsWith("ownmcp-") ? "ownmcp-..." : desktop} ${address}\n`);
  const window = user.CreateWindowExW(0, ptr(wide("STATIC")), ptr(wide("MAIL HANDLER")), 0x10cf0000 | 0x100, 500, 100, 400, 300, 0n, 0n, 0n, 0n);
  user.SetFocus(window);
  const message = new DataView(new ArrayBuffer(48));
  setInterval(() => {
    while (user.PeekMessageW(ptr(message), 0n, 0, 0, 1)) {
      if (message.getUint32(8, true) === 0x0100) appendFileSync(`${log}.keys`, "k\n");
      user.DispatchMessageW(ptr(message));
    }
  }, 5);
  setTimeout(() => process.exit(0), 6000);
} else if (mode === "app") {
  const [x = 0, y = 0, width = 400, height = 300] = numbers;
  const window = user.CreateWindowExW(0, ptr(wide("STATIC")), ptr(wide("OTHER PROGRAM")), 0x10cf0000 | 0x100, x, y, width, height, 0n, 0n, 0n, 0n);
  if (window === 0n) throw new Error("The other program has no window.");
  for (const above of [-1n, -2n]) user.SetWindowPos(window, above, 0, 0, 0, 0, 0x0013);
  user.SetFocus(window);
  const message = new DataView(new ArrayBuffer(48));
  setInterval(() => {
    while (user.PeekMessageW(ptr(message), 0n, 0, 0, 1)) {
      const kind = message.getUint32(8, true);
      if (kind === 0x0100) process.stdout.write("k\n");
      if (kind === 0x0202) user.SetFocus(window);
      user.DispatchMessageW(ptr(message));
    }
  }, 5);
}
