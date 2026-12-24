import fs from "node:fs";

const [folder = ".", megabytes = "1024"] = process.argv.slice(2);
const block = crypto.getRandomValues(new Uint8Array(65536));
const chunk = Buffer.concat(Array.from({ length: 128 }, () => block));
for (;;) {
  const file = fs.openSync(`${folder}\\front-load-${process.pid}.bin`, "w");
  for (let written = 0; written < Number(megabytes); written += 8) {
    fs.writeSync(file, chunk);
    await Bun.sleep(1);
  }
  fs.fsyncSync(file);
  fs.closeSync(file);
}
