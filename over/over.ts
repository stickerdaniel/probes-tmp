import { dlopen, FFIType as T, ptr } from "bun:ffi";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const kernel = dlopen("kernel32.dll", { CreateFileW: { args: [T.ptr, T.u32, T.u32, T.ptr, T.u32, T.u32, T.u64], returns: T.u64 }, CloseHandle: { args: [T.u64], returns: T.i32 } }).symbols;
const folder = mkdtempSync(path.join(tmpdir(), "over-"));
const source = path.join(folder, "waits.ts");
writeFileSync(source, "await Bun.sleep(60000);\n");
const at = (name: string) => path.join(folder, name);
const build = (name: string) => {
  const built = Bun.spawnSync([process.execPath, "build", "--compile", source, "--outfile", at(name)], { stdout: "ignore", stderr: "pipe" });
  return `${built.exitCode} ${built.stderr.toString().trim().split("\n").at(-1)?.replace(folder, "")}`;
};
const open = (name: string, share: number) => {
  const text = Buffer.from(`${at(name)}.exe\0`, "utf16le");
  return BigInt(kernel.CreateFileW(ptr(text), 0x80000000, share, null, 3, 0, 0n));
};
const say = (name: string, value: unknown) => console.log("OVER", name, JSON.stringify(value));
say("new path", build("a"));
say("over an unused program", build("a"));
const child = Bun.spawn([`${at("a")}.exe`], { stdout: "ignore" });
await Bun.sleep(1000);
say("over a running program", [child.exitCode === null ? "runs" : "ended", build("a")]);
child.kill();
await child.exited;
say("after its end", build("a"));
for (const [name, share] of [["open to read, shares read alone", 1], ["open to read, shares read and write", 3], ["open to read, shares all", 7]] as const) {
  const handle = open("a", share);
  say(name, [handle !== 0xffffffffffffffffn, build("a")]);
  kernel.CloseHandle(handle);
}
const waiting = open("a", 7);
rmSync(`${at("a")}.exe`);
say("removed while open", build("a"));
kernel.CloseHandle(waiting);
const codes: Record<string, number> = {};
await Promise.all(
  ["b", "c", "d"].map(async (name) => {
    build(name);
    for (let round = 0; round < 12; round += 1) {
      const ran = Bun.spawn([`${at(name)}.exe`], { stdout: "ignore" });
      await Bun.sleep(200);
      ran.kill();
      await ran.exited;
      const again = Bun.spawn([process.execPath, "build", "--compile", source, "--outfile", at(name)], { stdout: "ignore", stderr: "pipe" });
      const text = `${await again.exited} ${(await new Response(again.stderr).text()).trim().split("\n").at(-1)?.replace(folder, "").replace(name, "x")}`;
      codes[text] = (codes[text] ?? 0) + 1;
    }
  }),
);
say("36 builds right after the end, three at a time", codes);
