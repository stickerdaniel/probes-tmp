import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { user, wide } from "./win.ts";

const own = dlopen("user32.dll", { AllowSetForegroundWindow: { args: [T.u32], returns: T.i32 } }).symbols;
const kernel = dlopen("kernel32.dll", { GetLastError: { args: [], returns: T.u32 } }).symbols;
const window = user.CreateWindowExW(0x00000008, ptr(wide("STATIC")), ptr(wide("The app that gives the right")), 0x10cf0000 | 0x00000100, 0, 0, 400, 400, 0n, 0n, 0n, 0n);
const message = new DataView(new ArrayBuffer(48));
setInterval(() => {
  while (user.PeekMessageW(ptr(message), 0n, 0, 0, 1)) user.DispatchMessageW(ptr(message));
}, 5);
console.log(JSON.stringify({ window: String(window) }));
for await (const line of console) {
  const [pid = 0, at = 0] = line.split(" ").map(Number);
  while (Date.now() < at) await Bun.sleep(1);
  const allowed = pid === 0 ? -1 : own.AllowSetForegroundWindow(pid);
  console.log(JSON.stringify({ at: Date.now(), allowed, error: allowed === 0 ? kernel.GetLastError() : 0 }));
}
