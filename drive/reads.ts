import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [mode = "", silent = "", count = "1"] = process.argv.slice(2);
const say = (...words: unknown[]) => fs.writeSync(1, `${(performance.now() / 1000).toFixed(1)} ${words.join(" ")}\n`);
const within = <A>(work: Promise<A>, wait: number) => Promise.race([work.then(() => "answered", (error) => `failed ${error.code}`), Bun.sleep(wait).then(() => `nothing within ${wait} ms`)]);
const local = path.join(os.tmpdir(), `local-${process.pid}`);
fs.writeFileSync(local, "x");

const ask = (file: string): Promise<unknown> => {
  if (mode !== "child") return fs.promises.stat(file);
  const child = Bun.spawn(["/usr/bin/stat", file], { stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true });
  child.unref();
  children.push(child);
  return child.exited;
};
const children: Bun.Subprocess[] = [];

say(`${mode} asks ${count} times, cpus ${os.cpus().length}`);
const asked = Array.from({ length: Number(count) }, (_, index) => ask(`${silent}/file-${index}`));
say("the drive:", await within(Promise.all(asked), 3000));
for (const child of children) child.kill("SIGKILL");
say("a local asynchronous read:", await within(fs.promises.readFile(local), 3000));
say("a local asynchronous write:", await within(fs.promises.writeFile(local, "y"), 3000));
const started = performance.now();
say("a child process:", await within(Bun.spawn(["/bin/true"]).exited, 3000), (performance.now() - started).toFixed(0), "ms");
fs.rmSync(local, { force: true });
if (process.env["STAY"] === "1") {
  say("stays");
  await Bun.sleep(600_000);
}
say("leaves");
process.exit(0);
