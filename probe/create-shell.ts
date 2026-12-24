import { dlopen, FFIType as T } from "bun:ffi";
import fs from "node:fs";
import path from "node:path";
const { GetCurrentThreadId } = dlopen("kernel32.dll", { GetCurrentThreadId: { args: [], returns: T.u32 } }).symbols;
const file = path.join(path.dirname(process.execPath), "created.json");
fs.writeFileSync(`${file}.part`, JSON.stringify({ pid: process.pid, thread: GetCurrentThreadId(), executable: process.execPath, args: process.argv.slice(2), cwd: process.cwd(), env: process.env }));
fs.renameSync(`${file}.part`, file);
await Bun.sleep(20_000);
