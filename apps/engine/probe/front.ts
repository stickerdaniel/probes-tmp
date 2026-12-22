import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { input } from "./screen-win32.ts";

const user = dlopen("user32.dll", {
  GetForegroundWindow: { args: [], returns: T.u64 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  GetClassNameW: { args: [T.u64, T.ptr, T.i32], returns: T.i32 },
  IsWindowVisible: { args: [T.u64], returns: T.i32 },
}).symbols;
const window = user.GetForegroundWindow();
const owner = Uint32Array.of(0);
const text = new Uint16Array(256);
if (window !== 0n) user.GetWindowThreadProcessId(window, ptr(owner));
const length = window === 0n ? 0 : user.GetClassNameW(window, ptr(text), 256);
const listed = Bun.spawnSync(["tasklist", "/FI", `PID eq ${owner[0]}`, "/FO", "CSV", "/NH"]).stdout.toString().trim();
console.log(JSON.stringify({ window: String(window), pid: owner[0], class: Buffer.from(text.buffer, 0, length * 2).toString("utf16le"), visible: window !== 0n && user.IsWindowVisible(window) !== 0, process: listed.split(",")[0], ...input() }));
process.exit(0);
