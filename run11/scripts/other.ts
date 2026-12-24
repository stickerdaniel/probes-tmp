import { ptr } from "bun:ffi";
import { inFront, user, wide } from "./win.ts";

const [x = 0, y = 0, width = 400, height = 400, plain = 0] = process.argv.slice(2).map(Number);
const window = user.CreateWindowExW(plain === 1 ? 0 : 0x00000008, ptr(wide("STATIC")), ptr(wide("Another app")), 0x10cf0000 | 0x00000100, x, y, width, height, 0n, 0n, 0n, 0n);
if (window === 0n) throw new Error("The other app has no window.");
console.log(JSON.stringify({ window: String(window) }));

const message = new DataView(new ArrayBuffer(48));
setInterval(() => {
  while (user.PeekMessageW(ptr(message), 0n, 0, 0, 1)) {
    const released = message.getBigUint64(0, true) === window && message.getUint32(8, true) === 0x0202;
    user.DispatchMessageW(ptr(message));
    if (released) user.SetWindowPos(window, -2n, 0, 0, 0, 0, 0x0013);
  }
}, 10);

for await (const line of console) {
  if (line !== "try") continue;
  const answered = user.SetForegroundWindow(window) !== 0;
  await Bun.sleep(300);
  console.log(JSON.stringify({ answered, front: inFront().window === window }));
}
