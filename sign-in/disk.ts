import { closeSync, fsyncSync, openSync, writeSync } from "node:fs";
const [file = "", name = ""] = Bun.argv.slice(2);
const block = new Uint8Array(4096).fill(7);
const at = (time: number) => new Date(time).toISOString().slice(11, 23);
const handle = openSync(file, "w");
let slowest = 0, writes = 0, minute = Date.now();
for (;;) {
  const began = Date.now();
  writeSync(handle, block, 0, block.length, 0);
  fsyncSync(handle);
  const took = Date.now() - began;
  writes += 1;
  slowest = Math.max(slowest, took);
  if (took > 500) console.log(`SEEN ${at(began)} disk ${name} stood for ${took} ms until ${at(began + took)}`);
  if (Date.now() - minute > 60_000) {
    console.log(`SEEN ${at(Date.now())} disk ${name} ${writes} writes, slowest ${slowest} ms`);
    slowest = 0; writes = 0; minute = Date.now();
  }
  await Bun.sleep(100);
}
closeSync(handle);
