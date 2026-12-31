import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [repeats = "10", ...given] = process.argv.slice(2);
const variants = given.map((entry) => ({ name: entry.slice(0, entry.indexOf("=")), engine: entry.slice(entry.indexOf("=") + 1) }));
const median = (numbers: readonly number[]) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? Number.NaN;
const text = (command: string[]) => Bun.spawnSync(command, { stdout: "pipe", stderr: "ignore" }).stdout.toString();

const memory = async (pid: number) => {
  if (process.platform === "linux") {
    const rollup = await Bun.file(`/proc/${pid}/smaps_rollup`).text();
    const read = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+)`, "mu").exec(rollup)?.[1] ?? 0) / 1024;
    return { rss: read("Rss"), own: read("Private_Dirty") };
  }
  if (process.platform === "win32") {
    const [set = 0, own = 0] = text(["powershell", "-NoProfile", "-Command", `$p = Get-Process -Id ${pid}; "$($p.WorkingSet64) $($p.PrivateMemorySize64)"`]).trim().split(" ").map(Number);
    return { rss: set / 1048576, own: own / 1048576 };
  }
  const footprint = /phys_footprint: (\d+(?:\.\d+)?) ([KMG]B)/u.exec(text(["footprint", "-p", String(pid)]));
  const scale = { KB: 1 / 1024, MB: 1, GB: 1024 }[footprint?.[2] ?? "MB"] ?? 1;
  return { rss: Number(text(["ps", "-o", "rss=", "-p", String(pid)])) / 1024, own: Number(footprint?.[1] ?? Number.NaN) * scale };
};

const base = mkdtempSync(path.join(process.platform === "darwin" ? "/tmp" : tmpdir(), "s-"));
const home = (name: string) => {
  const folder = path.join(base, name);
  mkdirSync(path.join(folder, "local"), { recursive: true });
  mkdirSync(path.join(folder, "run"), { recursive: true, mode: 0o700 });
  const { XDG_DATA_HOME: _data, XDG_STATE_HOME: _state, XDG_CONFIG_HOME: _config, ...rest } = process.env;
  return { ...rest, HOME: folder, USERPROFILE: folder, LOCALAPPDATA: path.join(folder, "local"), APPDATA: path.join(folder, "local"), XDG_RUNTIME_DIR: path.join(folder, "run") };
};

const version = async (engine: string) => {
  const started = performance.now();
  await Bun.spawn([engine, "--version"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).exited;
  return performance.now() - started;
};

const daemon = async (engine: string, name: string) => {
  const started = performance.now();
  const child = Bun.spawn([engine, "daemon"], { env: home(name), stdin: "ignore", stdout: "ignore", stderr: "pipe" });
  const timer = setTimeout(() => child.kill("SIGKILL"), 30_000);
  let log = "";
  let ready = Number.NaN;
  const reading = (async () => {
    for await (const part of child.stderr.pipeThrough(new TextDecoderStream())) {
      log += part;
      if (Number.isNaN(ready) && log.includes("listening on ")) {
        ready = performance.now() - started;
        await Bun.sleep(3_000);
        measured.resolve(await memory(child.pid));
      }
    }
    measured.resolve({ rss: Number.NaN, own: Number.NaN });
  })();
  const measured = Promise.withResolvers<{ rss: number; own: number }>();
  const { rss, own } = await measured.promise;
  child.kill("SIGKILL");
  clearTimeout(timer);
  await child.exited;
  await reading;
  if (Number.isNaN(ready)) console.log(`${name} did not listen: ${log.slice(0, 400)}`);
  return { ready, rss, own };
};

const seen = new Map(variants.map(({ name }) => [name, { version: [] as number[], ready: [] as number[], rss: [] as number[], own: [] as number[] }]));
for (const { engine } of variants) await version(engine);
for (let round = 0; round < Number(repeats) * 3; round += 1) for (const { name, engine } of variants) seen.get(name)?.version.push(await version(engine));
for (let round = 0; round < Number(repeats); round += 1)
  for (const { name, engine } of variants) {
    const { ready, rss, own } = await daemon(engine, `${variants.findIndex((one) => one.name === name)}${round}`);
    const kept = seen.get(name);
    kept?.ready.push(ready);
    kept?.rss.push(rss);
    kept?.own.push(own);
  }
for (const [name, kept] of seen)
  console.log(`START ${process.platform} ${name} version=${median(kept.version).toFixed(0)}ms daemon=${median(kept.ready).toFixed(0)}ms (${Math.min(...kept.ready).toFixed(0)} to ${Math.max(...kept.ready).toFixed(0)}) resident=${median(kept.rss).toFixed(1)}MiB own=${median(kept.own).toFixed(1)}MiB n=${kept.ready.length}`);
rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
process.exit(0);
