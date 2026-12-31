import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { endpoint } from "../src/endpoint.ts";
import { type ActionName, actions, type Input } from "@ownmcp.dev/actions/registry";
import type { Endpoint } from "../src/endpoint.ts";
import { callerOver } from "../src/rpc.ts";
import { connect } from "../src/transport.ts";

const callAction = <Name extends ActionName>(target: Endpoint, name: Name, input: Input<Name>) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const duplex = yield* connect(target);
        if (duplex === "absent") return yield* Effect.die(new Error("The engine does not listen."));
        return yield* (yield* callerOver(duplex, actions))(name, input);
      }),
    ),
  );

const [label = "", out = ""] = process.argv.slice(2);
const reads = Number(process.env["LOAD_READS"] ?? 100);
const win = process.platform === "win32";
if (process.env["LOAD_INSIDE"] !== "1") {
  const inside = fs.mkdtempSync(path.join(win ? os.tmpdir() : "/tmp", "load-"));
  for (const name of ["codex", "local", "roaming"]) fs.mkdirSync(path.join(inside, name));
  const own = { ...process.env, LOAD_INSIDE: "1", LOAD_ROOT: inside, HOME: inside, USERPROFILE: inside, LOCALAPPDATA: path.join(inside, "local"), APPDATA: path.join(inside, "roaming"), CODEX_HOME: path.join(inside, "codex") } as Record<string, string>;
  delete own["XDG_DATA_HOME"];
  const ran = spawnSync(process.execPath, process.argv.slice(1), { env: own, stdio: "inherit" });
  process.exit(ran.status ?? 1);
}
const home = process.env["LOAD_ROOT"] ?? "";
const program = path.join(import.meta.dir, "..", "dist", win ? "ownmcp-engine.exe" : "ownmcp-engine");
const log = fs.openSync(path.join(home, "engine.log"), "w");
const engine = Bun.spawn([program, "daemon"], { env: process.env, stdin: "ignore", stdout: log, stderr: log });
const say = (row: object) => {
  const line = JSON.stringify({ label, os: process.platform, ...row });
  console.log(line);
  if (out !== "") fs.appendFileSync(out, `${line}\n`);
};
const fail = (why: string): never => {
  say({ failed: why });
  console.log(fs.readFileSync(path.join(home, "engine.log"), "utf8").slice(-3000));
  engine.kill();
  process.exit(1);
};
const target = await Effect.runPromise(endpoint);
const setup = async () => {
  const from = performance.now();
  const { clients } = await callAction(target, "client setup", {});
  return { ms: performance.now() - from, states: Object.fromEntries(clients.map(({ client, registration }) => [client, registration.state])) };
};
for (let tries = 0; ; tries += 1) {
  if (await callAction(target, "status show", {}).then(() => true, () => false)) break;
  if (tries > 120) fail("the engine does not answer");
  await Bun.sleep(500);
}
const connected = await callAction(target, "client connect", { client: "codex-cli" });
const file = path.join(process.env["CODEX_HOME"] ?? "", "config.toml");
if (connected.state === "client_managed" && connected.step.kind === "add") fs.writeFileSync(file, connected.step.entry);
const first = await setup();
if (first.states["codex-cli"] !== "valid") fail(`the entry is ${first.states["codex-cli"]}, connect said ${JSON.stringify(connected)}`);

const powershell = (script: string) => spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8" }).stdout.trim();
const helperPids = () => (win ? powershell("Get-CimInstance Win32_Process -Filter \"CommandLine like '%file-check%' and Name='ownmcp-engine.exe'\" | ForEach-Object { $_.ProcessId }") : spawnSync("pgrep", ["-f", "ownmcp-engine file-check"], { encoding: "utf8" }).stdout.trim()).split(/\s+/).filter(Boolean).map(Number);
const cost = (pid: number) => {
  if (process.platform === "linux") {
    const smaps = fs.readFileSync(`/proc/${pid}/smaps_rollup`, "utf8");
    const kB = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+)`, "m").exec(smaps)?.[1] ?? 0);
    const fields = fs.readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1]?.split(" ") ?? [];
    return { residentMB: Math.round(kB("Rss") / 1024), ownMB: Math.round((kB("Private_Dirty") + kB("Private_Clean")) / 1024), cpuMs: (Number(fields[11]) + Number(fields[12])) * 10 };
  }
  if (win) {
    const [resident = "0", own = "0", cpu = "0"] = powershell(`$p = Get-Process -Id ${pid}; "$($p.WorkingSet64) $($p.PrivateMemorySize64) $($p.TotalProcessorTime.TotalMilliseconds)"`).split(" ");
    return { residentMB: Math.round(Number(resident) / 1048576), ownMB: Math.round(Number(own) / 1048576), cpuMs: Math.round(Number(cpu.replace(",", "."))) };
  }
  const [rss = "0", time = "0:0"] = spawnSync("ps", ["-o", "rss=,time=", "-p", String(pid)], { encoding: "utf8" }).stdout.trim().split(/\s+/);
  const [minutes = "0", seconds = "0"] = time.split(":");
  const footprint = /phys_footprint: (\d+) (\w+)/.exec(spawnSync("footprint", ["-p", String(pid)], { encoding: "utf8" }).stdout ?? "");
  return { residentMB: Math.round(Number(rss) / 1024), ownMB: footprint === null ? -1 : Math.round(Number(footprint[1]) / (footprint[2] === "KB" ? 1024 : 1)), cpuMs: Math.round((Number(minutes) * 60 + Number(seconds)) * 1000) };
};

const phase = async (name: string, isCold: boolean) => {
  const taken: number[] = [];
  const states: { [state: string]: number } = {};
  let unknown = 0;
  for (let at = 0; at < reads; at += 1) {
    if (isCold) for (const pid of helperPids()) process.kill(pid, "SIGKILL");
    await Bun.sleep(isCold ? 100 : 250);
    const read = await setup();
    taken.push(read.ms);
    const state = read.states["codex-cli"] ?? "none";
    states[state] = (states[state] ?? 0) + 1;
    unknown += Object.values(read.states).filter((each) => each === "unknown").length;
  }
  taken.sort((a, b) => a - b);
  const at = (share: number) => Math.round((taken[Math.min(taken.length - 1, Math.ceil(share * taken.length) - 1)] ?? 0) * 10) / 10;
  say({ phase: name, median: at(0.5), p95: at(0.95), worst: at(1), codex: states, unknownOfAll: unknown });
};

const hasHelper = label === "new";
const helperCost = () => {
  const helpers = helperPids();
  return { helpers: helpers.length, ...(helpers[0] === undefined ? {} : cost(helpers[0])) };
};
const cores = Number(process.env["LOAD_CORES"] ?? os.cpus().length);
say({ cores, ready: true });
await phase("idle", false);
if (hasHelper) say({ after: "idle", ...helperCost(), engine: cost(engine.pid) });
if (hasHelper) await phase("idle, helper started anew", true);
const burners = Array.from({ length: cores }, () => Bun.spawn([process.execPath, "-e", "const end = Date.now() + 900000; while (Date.now() < end);"], { stdout: "ignore", stderr: "ignore" }));
await Bun.sleep(1500);
await phase("busy", false);
if (hasHelper) say({ after: "busy", ...helperCost() });
if (hasHelper) await phase("busy, helper started anew", true);
for (const burner of burners) burner.kill("SIGKILL");
engine.kill("SIGKILL");
await Bun.sleep(1500);
say({ helpersAfterTheEngine: helperPids().length });
process.exit(0);
