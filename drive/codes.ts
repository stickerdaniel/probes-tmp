import fs from "node:fs";
import path from "node:path";

const [label = ""] = process.argv.slice(2);
const file = "Z:\\f1\\a.txt";
const uses: Record<string, () => unknown> = {
  stat: () => fs.statSync(file, { throwIfNoEntry: false }) !== undefined,
  "stat folder": () => fs.statSync(path.dirname(file), { throwIfNoEntry: false }) !== undefined,
  open: () => fs.closeSync(fs.openSync(file, "r")),
  remove: () => fs.rmSync("Z:\\f1\\none.txt", { force: true }),
  rename: () => fs.renameSync("Z:\\f1\\a.txt", "Z:\\f1\\b.txt"),
  write: () => fs.writeFileSync("Z:\\f1\\new.txt", "x"),
};
for (const round of [1, 2])
  for (const [name, use] of Object.entries(uses)) {
    const begun = performance.now();
    let result: unknown;
    try {
      result = { value: use() };
    } catch (error) {
      const { code, syscall, errno, message } = error as NodeJS.ErrnoException;
      result = { code, syscall, errno, message };
    }
    fs.writeSync(1, `${JSON.stringify({ codes: label, round, name, ms: Math.round(performance.now() - begun), result })}\n`);
  }
