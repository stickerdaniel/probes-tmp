import { dlopen, FFIType, ptr } from "bun:ffi";
import fs from "node:fs";
import net from "node:net";

const { log, address, writer, onMarker }: { readonly log: string; readonly address: string; readonly writer: "stream" | "pipe"; readonly onMarker: "exit" | "live" } = JSON.parse(process.env["MEASURE"] ?? "{}");
const say = (event: object) => fs.appendFileSync(log, `${JSON.stringify(event)}\n`);
const size = 4096;
const state = { started: 0, taken: 0, finished: 0, ticks: 0 };

const streamWrite = (bytes: Uint8Array) =>
  new Promise<void>((resolve, reject) => {
    process.stdout.write(bytes, (error) => (error ? reject(error) : resolve()));
  });

const pipeWrite = () => {
  const { symbols } = dlopen("kernel32.dll", {
    GetStdHandle: { args: [FFIType.u32], returns: FFIType.u64 },
    SetNamedPipeHandleState: { args: [FFIType.u64, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
    WriteFile: { args: [FFIType.u64, FFIType.ptr, FFIType.u32, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
  });
  const handle = symbols.GetStdHandle(0xfffffff5);
  if (!symbols.SetNamedPipeHandleState(handle, ptr(Uint32Array.of(1)), null, null)) throw new Error("stdout is no pipe");
  const written = new Uint32Array(1);
  return async (bytes: Uint8Array) => {
    for (let offset = 0; ; await Bun.sleep(5)) {
      const part = bytes.subarray(offset);
      if (!symbols.WriteFile(handle, ptr(part), part.length, ptr(written), null)) throw new Error("WriteFile failed");
      offset += written[0] ?? 0;
      state.taken += written[0] ?? 0;
      if (offset >= bytes.length) return;
    }
  };
};

const write = writer === "pipe" ? pipeWrite() : streamWrite;
process.stdout.on("error", () => undefined);
let stopped = false;
setInterval(() => {
  state.ticks += 1;
  say({ e: "tick", ...state });
}, 25);
const link = net.connect(address);
link.on("error", (error) => say({ e: "link", error: String(error) }));
link.on("data", (chunk: Uint8Array) => {
  stopped = true;
  say({ e: "marker", bytes: chunk.length, ...state });
  if (onMarker === "exit") process.exit(7);
});
link.on("connect", () => say({ e: "linked" }));
link.on("end", () => process.exit(8));

const piece = new Uint8Array(size).fill(0xaa);
while (!stopped) {
  state.started += size;
  await write(piece).catch(() => undefined);
  state.finished += size;
}
say({ e: "stopped", ...state });
