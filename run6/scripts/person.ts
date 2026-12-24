import { mouse, user } from "./win.ts";

const [what, x, y, during = "0"] = process.argv.slice(2);
if (what === "click") {
  user.SetCursorPos(Number(x), Number(y));
  await Bun.sleep(100);
  mouse(0x0002);
  mouse(0x0004);
}
if (what === "move") {
  const until = Date.now() + Number(during);
  for (let step = 0; Date.now() < until; step += 1) {
    mouse(0x0001, step % 2 === 0 ? 6 : -6, 0);
    await Bun.sleep(50);
  }
}
