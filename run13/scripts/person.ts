import { key, keyboardFocus, mouse, user } from "./win.ts";

const [what, ...given] = process.argv.slice(2);
const [first = 0, second = 0, hold = 0, repeats = 0] = given.map(Number);
if (what === "click") {
  user.SetCursorPos(first, second);
  await Bun.sleep(100);
  mouse(0x0002);
  mouse(0x0004);
}
if (what === "key") {
  const before = keyboardFocus();
  const until = performance.now() + hold;
  key(first, second, false);
  if (repeats === 1) {
    await Bun.sleep(500);
    while (performance.now() < until) {
      key(first, second, false);
      await Bun.sleep(33);
    }
  }
  await Bun.sleep(Math.max(0, until - performance.now()));
  const during = keyboardFocus();
  key(first, second, true);
  console.log(JSON.stringify({ before, during, after: keyboardFocus() }));
}
