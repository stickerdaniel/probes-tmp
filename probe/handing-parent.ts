import { dlopen, FFIType as T, ptr } from "bun:ffi";

const kernel = dlopen("kernel32.dll", {
  GetStdHandle: { args: [T.u32], returns: T.u64 },
  GetCurrentProcess: { args: [], returns: T.u64 },
  DuplicateHandle: { args: [T.u64, T.u64, T.u64, T.ptr, T.u32, T.i32, T.u32], returns: T.i32 },
}).symbols;
const own = kernel.GetCurrentProcess();
const copy = new BigUint64Array(1);
if (!kernel.DuplicateHandle(own, kernel.GetStdHandle(0xffff_fff5), own, ptr(copy), 0, 1, 2)) throw new Error("DuplicateHandle failed");
const child = Bun.spawn(process.argv.slice(2), { stdin: "inherit", stdout: "inherit", stderr: "inherit" });
process.exit(await child.exited);
