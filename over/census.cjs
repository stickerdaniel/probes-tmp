const fs = require("node:fs");
const file = require("node:path").join(__dirname, "census.txt");
if (require("node:worker_threads").isMainThread) {
  const name = [process.execPath, ...process.argv.slice(1)].join(" ").replaceAll("\n", " ").slice(0, 300);
  const began = Date.now();
  const note = (end) => { try { fs.appendFileSync(file, `${end}\t${process.pid}\t${process.ppid}\t${Date.now() - began}\t${name}\n`); } catch {} };
  note("start");
  process.on("exit", (code) => note(`exit ${process.exitCode ?? code}`));
}
