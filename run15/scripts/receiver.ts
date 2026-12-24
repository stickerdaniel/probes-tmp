import { dlopen, FFIType as T, ptr } from "bun:ffi";

const [kind = "plain", lateAt = "0"] = process.argv.slice(2);
const kernel = dlopen("kernel32.dll", { GetModuleHandleW: { args: [T.ptr], returns: T.u64 } }).symbols;
const name = Buffer.from("user32.dll\0", "utf16le");
const load = () => dlopen("user32.dll", { AllowSetForegroundWindow: { args: [T.u32], returns: T.i32 } });
const say = () => console.log(JSON.stringify({ at: Date.now(), user32: kernel.GetModuleHandleW(ptr(name)) !== 0n }));
if (kind === "user32") load();
say();
if (kind === "late") {
  for await (const line of console) {
    await Bun.sleep(Math.max(0, Number(line) + Number(lateAt) - Date.now()));
    load();
    say();
  }
}
await Bun.sleep(20_000);
