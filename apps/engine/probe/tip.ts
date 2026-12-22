import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { dlopen, FFIType as T } from "bun:ffi";
import { Effect } from "effect";
import { locate } from "../../../packages/browser/locator.ts";

const user = dlopen("user32.dll", {
  AllowSetForegroundWindow: { args: [T.u32], returns: T.i32 },
  keybd_event: { args: [T.u8, T.u8, T.u32, T.u64], returns: T.void },
}).symbols;
const step = process.argv[2];
if (step === "allow") console.log("allowed", user.AllowSetForegroundWindow(process.pid));
if (step === "input") {
  user.keybd_event(0x10, 0, 0, 0n);
  user.keybd_event(0x10, 0, 2, 0n);
  console.log("shift pressed");
}
if (step === "once" || step === "twice") {
  const { executable } = await Effect.runPromise(locate);
  const directory = mkdtempSync(path.join(tmpdir(), "signin-tip-"));
  const start = (...args: ReadonlyArray<string>) => Bun.spawn([executable, `--user-data-dir=${directory}`, "--no-first-run", "--no-default-browser-check", ...args, "about:blank"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  const main = start();
  await Bun.sleep(4_000);
  if (step === "twice") {
    const second = start("--profile-directory=Profile 1");
    console.log("second chrome.exe ended with", await Promise.race([second.exited, Bun.sleep(10_000).then(() => "no end")]));
    await Bun.sleep(3_000);
  }
  Bun.spawnSync(["taskkill", "/T", "/F", "/PID", String(main.pid)]);
  await main.exited;
  await Bun.sleep(1_000);
  try {
    rmSync(directory, { recursive: true, force: true });
  } catch {}
}
process.exit(0);
