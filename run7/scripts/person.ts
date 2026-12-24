import { key, mouse, tap, user } from "./win.ts";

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
if (what === "touch" || what === "pen") console.log(JSON.stringify(await tap(what, Number(x), Number(y))));
if (what === "key") {
  const [code, scan, hold, repeats] = process.argv.slice(3).map(Number);
  if (code === undefined || scan === undefined || hold === undefined) throw new Error("The key is incomplete.");
  const until = performance.now() + hold;
  key(code, scan, false);
  if (repeats === 1) {
    await Bun.sleep(500);
    while (performance.now() < until) {
      key(code, scan, false);
      await Bun.sleep(33);
    }
  }
  await Bun.sleep(Math.max(0, until - performance.now()));
  key(code, scan, true);
}
