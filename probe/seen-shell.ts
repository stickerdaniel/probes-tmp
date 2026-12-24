import { dlopen, FFIType as T, ptr } from "bun:ffi";
import fs from "node:fs";
import path from "node:path";
const kernel = dlopen("kernel32.dll", { GetStartupInfoW: { args: [T.ptr], returns: T.void }, GetStdHandle: { args: [T.u32], returns: T.u64 }, GetConsoleWindow: { args: [], returns: T.u64 }, GetFileType: { args: [T.u64], returns: T.u32 } }).symbols;
const info = Buffer.alloc(104);
kernel.GetStartupInfoW(ptr(info));
const std = [0xffff_fff6, 0xffff_fff5, 0xffff_fff4].map((which) => { const handle = kernel.GetStdHandle(which); return `0x${BigInt(handle).toString(16)} type ${kernel.GetFileType(handle)}`; });
fs.writeFileSync(path.join(path.dirname(process.execPath), "seen.json"), JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), flags: `0x${info.readUInt32LE(60).toString(16)}`, showWindow: info.readUInt16LE(64), std, console: String(kernel.GetConsoleWindow()) }));
await Bun.sleep(20_000);
