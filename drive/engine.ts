import fs from "node:fs";

const [mode = "", ...paths] = process.argv.slice(2);
const say = (...words: unknown[]) => fs.writeSync(1, `${mode} ${(performance.now() / 1000).toFixed(1)} ${words.join(" ")}\n`);
const read = async (file: string) => {
  const handle = await fs.promises.open(file, fs.constants.O_RDONLY);
  await handle.readFile();
  await handle.close();
};

if (mode === "helper") {
  process.stdin.on("end", () => process.exit(0));
  process.stdin.resume();
  await Promise.all(paths.map(async (file) => {
    await read(file).catch(() => undefined);
    fs.writeSync(1, `${file}\n`);
  }));
  process.exit(0);
}
if (mode === "engine") {
  const child = Bun.spawn([process.execPath, "helper", ...paths], { stdin: "pipe", stdout: "pipe", stderr: "ignore", windowsHide: true, detached: true });
  child.unref();
  const answered = await Promise.race([child.exited.then(() => "answered"), Bun.sleep(3000).then(() => "silent")]);
  say("helper", child.pid, answered);
  if (process.env["ENDS"] === "kill") child.kill();
  if (process.env["ENDS"] === "stay") await Bun.sleep(600_000);
  say("leaves");
  process.exit(0);
}
if (mode === "reads") {
  say("asks");
  say(await Promise.race([Promise.all(paths.map(read)).then(() => "answered", (error) => `failed ${error.code}`), Bun.sleep(Number(process.env["WAIT"] ?? 3000)).then(() => "silent")]));
  say("leaves");
  process.exit(0);
}
