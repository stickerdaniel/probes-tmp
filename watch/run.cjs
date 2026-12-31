const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async ({ label, command, minutes, here }) => {
  const temp = process.env.RUNNER_TEMP;
  const { DefaultArtifactClient } = require(path.join(temp, "client", "node_modules", "@actions", "artifact"));
  const client = new DefaultArtifactClient();
  const out = path.join(temp, "out");
  fs.mkdirSync(out, { recursive: true });
  const drillFile = path.join(out, "drill.txt");
  const watchFile = path.join(out, "watch.txt");
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(ACTIONS_|INPUT_)/u.test(name)));
  const watch = spawn("pwsh", ["-NoProfile", "-File", path.join(here, "watch.ps1"), watchFile], { env, stdio: "ignore", windowsHide: true });
  const file = fs.openSync(drillFile, "a");
  const started = Date.now();
  const drill = spawn("C:\\Program Files\\Git\\bin\\bash.exe", ["--noprofile", "--norc", "-e", "-o", "pipefail", "-c", command], { env, stdio: ["ignore", file, file], windowsHide: true });
  let code;
  const ended = new Promise((resolve) => drill.once("exit", (value) => resolve((code = value ?? -1))));
  let count = 0;
  const upload = async () => {
    count += 1;
    const at = path.join(temp, `at-${count}`);
    fs.cpSync(out, at, { recursive: true });
    const files = fs.readdirSync(at).map((name) => path.join(at, name));
    await client.uploadArtifact(`${label}-${String(count).padStart(2, "0")}`, files, at, { retentionDays: 3 }).catch((error) => console.log(`upload ${count}: ${error.message}`));
    const last = (name) => fs.readFileSync(name, "utf8").trimEnd().split("\n").at(-1)?.slice(0, 700);
    console.log(`${Math.round((Date.now() - started) / 1000)} s | ${fs.existsSync(watchFile) ? last(watchFile) : "no watch"} | ${last(drillFile)?.slice(0, 160)}`);
  };
  const limit = started + minutes * 60_000;
  while (code === undefined && Date.now() < limit) {
    await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, 55_000))]);
    await upload();
  }
  fs.appendFileSync(drillFile, code === undefined ? `\nHANGS after ${minutes} minutes\n` : `\nexit ${code} after ${Math.round((Date.now() - started) / 1000)} s\n`);
  await new Promise((resolve) => setTimeout(resolve, 11_000));
  await upload();
  watch.kill();
  console.log(fs.readFileSync(watchFile, "utf8"));
  console.log(fs.readFileSync(drillFile, "utf8").split("\n").map((line) => line.slice(0, 400)).join("\n"));
  return code;
};
