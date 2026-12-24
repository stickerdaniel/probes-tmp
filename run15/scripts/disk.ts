import fs from "node:fs";

const [folder = ".", name = "disk"] = process.argv.slice(2);
fs.mkdirSync(folder, { recursive: true });
const file = fs.openSync(`${folder}\\front-disk.bin`, "w");
const block = new Uint8Array(4096);
let [count, total] = [0, 0];
let minute = Date.now();
const say = (row: object) => fs.appendFileSync(`front/out/${name}.jsonl`, `${JSON.stringify(row)}\n`);
for (;;) {
  const at = Date.now();
  const started = performance.now();
  fs.writeSync(file, block, 0, block.length, 0);
  fs.fsyncSync(file);
  const ms = Math.round(performance.now() - started);
  count += 1;
  total += ms;
  if (ms >= 100) say({ at, ms });
  if (at - minute > 60_000) {
    say({ at, count, mean: total / count });
    [count, total, minute] = [0, 0, at];
  }
  await Bun.sleep(100);
}
