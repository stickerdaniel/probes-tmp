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

let racing = false;
let seen = { tries: 0, answered: 0, front: 0 };
const race = () => {
  if (!racing) return;
  seen = { tries: seen.tries + 1, answered: seen.answered + (user.SetForegroundWindow(window) !== 0 ? 1 : 0), front: seen.front + (inFront().window === window ? 1 : 0) };
  setTimeout(race, 1);
};

for await (const line of console) {
  if (line === "start") {
    seen = { tries: 0, answered: 0, front: 0 };
    racing = true;
    race();
  }
  if (line.startsWith("ask ")) {
    const [app = 0, at = 0, delay = 0] = line.split(" ").slice(1).map(Number);
    const deadline = Date.now() + 10_000;
    while (app !== 0 && inFront().pid !== app && Date.now() < deadline) await Bun.sleep(1);
    const front = Date.now();
    const due = app === 0 ? at : front + delay;
    while (Date.now() < due) await Bun.sleep(1);
    const asked = Date.now();
    const answered = user.SetForegroundWindow(window);
    await Bun.sleep(50);
    const soon = inFront().pid;
    await Bun.sleep(150);
    console.log(JSON.stringify({ appInFrontAt: app === 0 ? undefined : front, at: asked, answered, soon, front: inFront().pid }));
  }
  if (line === "stop") {
    racing = false;
    console.log(JSON.stringify(seen));
  }
}
