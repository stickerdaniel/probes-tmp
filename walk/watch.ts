import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";

const [source = "", file = "", stop = ""] = process.argv.slice(2);
const windows = process.platform === "win32";
const { shownWindows } = await import(path.join(source, `packages/browser/test/user-windows-${windows ? "win32" : "linux"}.ts`));

const reader = async () => {
  if (!windows) {
    return {
      active: () => Number(/0x[0-9a-f]+/.exec(Bun.spawnSync(["xprop", "-root", "_NET_ACTIVE_WINDOW"]).stdout.toString())?.[0] ?? 0),
      nameOf: (pid: number) => {
        try {
          return readFileSync(`/proc/${pid}/comm`, "utf8").trim();
        } catch {
          return "gone";
        }
      },
    };
  }
  const { dlopen, FFIType, ptr } = await import("bun:ffi");
  const user = dlopen("user32.dll", { GetForegroundWindow: { args: [], returns: FFIType.u64 } }).symbols;
  const kernel = dlopen("kernel32.dll", {
    OpenProcess: { args: [FFIType.u32, FFIType.i32, FFIType.u32], returns: FFIType.u64 },
    CloseHandle: { args: [FFIType.u64], returns: FFIType.i32 },
    QueryFullProcessImageNameW: { args: [FFIType.u64, FFIType.u32, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
  }).symbols;
  return {
    active: () => Number(user.GetForegroundWindow()),
    nameOf: (pid: number) => {
      const handle = kernel.OpenProcess(0x1000, 0, pid);
      if (handle === 0n) return "gone";
      const text = new Uint16Array(1024);
      const length = Uint32Array.of(text.length);
      const read = kernel.QueryFullProcessImageNameW(handle, 0, ptr(text), ptr(length));
      kernel.CloseHandle(handle);
      return read === 0 ? "unknown" : (String.fromCharCode(...text.subarray(0, length[0])).split("\\").at(-1) ?? "");
    },
  };
};

const { active, nameOf } = await reader();
const names = new Map<number, string>();
let last = "";
while (!existsSync(stop)) {
  try {
    const shown = shownWindows().map((window: { number: number; owner: number; details: () => { title?: string; width?: number; height?: number } }) => {
      if (!names.has(window.owner)) names.set(window.owner, nameOf(window.owner));
      return { number: window.number, owner: window.owner, name: names.get(window.owner), ...window.details() };
    });
    const line = JSON.stringify({ active: active(), windows: shown });
    if (line !== last) appendFileSync(file, `${JSON.stringify({ t: Date.now() })}\t${line}\n`);
    last = line;
  } catch (error) {
    appendFileSync(file, `${JSON.stringify({ t: Date.now() })}\t${JSON.stringify({ active: 0, windows: [], error: String(error) })}\n`);
  }
  await Bun.sleep(50);
}
