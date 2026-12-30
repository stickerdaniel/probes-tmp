import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { Effect, Result } from "effect";
import { callerOver } from "../src/rpc.ts";
import { dial, Transport } from "../src/transport.ts";
import { type Environment, isolatedEnvironment, scratch, until } from "./harness.ts";
import { held } from "./held.ts";
import { childTarget, testEngineOf } from "./platform-engine.ts";
import { stdioIn } from "./stdio-arguments.ts";

const preload = path.join(import.meta.dir, "ping-limit.ts");
const fixture = ["--preload", preload, ...testEngineOf(path.join(import.meta.dir, "held-engine.ts"))];
const limits = (process.env["LIMITS"] ?? "default,30 seconds").split(",");
const only = process.env["ONLY"];
const posix = process.platform !== "win32";
const seconds = (since: number) => Math.round((performance.now() - since) / 100) / 10;
const children: Bun.Subprocess[] = [];
const kept = <C extends Bun.Subprocess>(child: C) => (children.push(child), child);

const folders: string[] = [];

const engine = async (limit: string) => {
  const place = scratch("ping");
  const log = path.join(place, "held.log");
  fs.writeFileSync(log, "");
  const env: Environment = { ...isolatedEnvironment(), OWNMCP_HELD_LOG: log, PING_LIMIT: limit };
  folders.push(place, env["HOME"] ?? place);
  const child = kept(Bun.spawn([process.execPath, ...fixture, "daemon", "--supervised"], { env, stdin: "pipe", stdout: "pipe", stderr: Bun.file(path.join(place, "stderr.txt")) }));
  const { value } = await child.stdout.getReader().read();
  const first = new TextDecoder().decode(value);
  if (!first.startsWith("ready ")) throw new Error(`The engine is not ready: ${JSON.stringify(first)}, exit ${await Promise.race([child.exited, Bun.sleep(5_000)])}, ${fs.readFileSync(path.join(place, "stderr.txt"), "utf8").slice(-400)}`);
  const seen = () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean);
  return { env, child, target: childTarget(env["HOME"] ?? ""), seen, opened: (count: number) => until(async () => seen().length >= count, 60_000, `Call ${count}`) };
};

const cli = (env: Environment, verb: string, open: boolean) => {
  const child = kept(Bun.spawn([process.execPath, ...fixture, "cli", "held", verb, "--held", String(open)], { env, stdin: "ignore", stdout: "pipe", stderr: "pipe" }));
  const ended = Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]).then(([stdout, stderr, code]) => ({ at: performance.now(), said: (stdout + stderr).trim().split("\n")[0], code }));
  return { child, ended };
};

type Ended = { readonly at: number; readonly said: string | undefined; readonly code: number };

const told = async (ended: Promise<Ended>, since: number, wait: number) => {
  const end = await Promise.race([ended, Bun.sleep(wait).then(() => undefined)]);
  return end === undefined ? "still open" : `${Math.round((end.at - since) / 100) / 10} s, exit ${end.code}: ${end.said}`;
};

const engineStalls = async (limit: string, pause: number) => {
  const { env, child, seen, opened } = await engine(limit);
  const read = cli(env, "read", true);
  const change = cli(env, "change", true);
  await opened(2);
  const client = new Client({ name: "ping", version: "1.0.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [...fixture, ...stdioIn(env)], env, stderr: "ignore" }));
  const began = performance.now();
  const assistant: Promise<Ended> = client.callTool({ name: "ownmcp_held_read", arguments: { held: true } }).then((answer) => ({ at: performance.now(), said: JSON.stringify(answer.content).slice(0, 90), code: 0 }), (error: unknown) => ({ at: performance.now(), said: String(error), code: 1 }));
  await opened(3);
  child.kill("SIGSTOP");
  const later = cli(env, "change", false);
  await Bun.sleep(pause);
  child.kill("SIGCONT");
  const [r, c, a, l] = await Promise.all([told(read.ended, began, 9_000), told(change.ended, began, 9_000), told(assistant, began, 9_000), told(later.ended, began, 9_000)]);
  const next = await told(cli(env, "read", false).ended, performance.now(), 30_000);
  return { read: r, change: c, assistant: a, "change sent during the pause": l, "arrived at the engine": seen().join(" "), "engine alive": child.exitCode === null, "next call": next };
};

const allStall = async (limit: string, pause: number, engineAt: number, clientAt: number) => {
  const { env, child, opened } = await engine(limit);
  const read = cli(env, "read", true);
  await opened(1);
  const began = performance.now();
  await Bun.sleep(Math.min(engineAt, clientAt));
  (engineAt <= clientAt ? child : read.child).kill("SIGSTOP");
  await Bun.sleep(Math.abs(engineAt - clientAt));
  (engineAt <= clientAt ? read.child : child).kill("SIGSTOP");
  await Bun.sleep(pause);
  child.kill("SIGCONT");
  read.child.kill("SIGCONT");
  return { read: await told(read.ended, began, 12_000) };
};

const killed = async (limit: string, stopped: boolean) => {
  const { env, child, target, opened } = await engine(limit);
  const direct = (name: string) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const duplex = yield* Effect.acquireRelease(dial(target), (one) => Effect.sync(one.destroy));
          const call = yield* callerOver(duplex, held, "interface");
          const result = yield* Effect.result(call(name, { held: true }));
          return { at: performance.now(), said: Result.isFailure(result) ? result.failure._tag : "answered", code: 0 };
        }),
      ).pipe(Effect.provide(Transport.layer)),
    );
  const read = direct("held read");
  const change = direct("held change");
  const command = cli(env, "read", true);
  await opened(3);
  if (stopped) {
    child.kill("SIGSTOP");
    await Bun.sleep(1_000);
  }
  const began = performance.now();
  child.kill("SIGKILL");
  const ms = async (ended: Promise<Ended>) => {
    const end = await Promise.race([ended, Bun.sleep(45_000).then(() => undefined)]);
    return end === undefined ? "still open" : `${Math.round(end.at - began)} ms: ${end.said}`;
  };
  return { read: await ms(read), change: await ms(change), command: await ms(command.ended) };
};

const cases: Array<readonly [string, (limit: string) => Promise<object>]> = [
  ["the engine is killed", (limit) => killed(limit, false)],
  ...(posix
    ? ([
        ["a stopped engine is killed", (limit: string) => killed(limit, true)],
        ...[4_000, 8_000, 12_000, 20_000, 40_000].map((pause) => [`the engine alone stands still for ${pause / 1000} s`, (limit: string) => engineStalls(limit, pause)] as const),
        ...[500, 1_500, 2_500, 3_500, 4_500].map((at) => [`all stand still for 12 s from ${at} ms on, no ping under way`, (limit: string) => allStall(limit, 12_000, at, at)] as const),
        ["all stand still for 12 s, a ping under way", (limit: string) => allStall(limit, 12_000, 4_000, 6_000)],
        ["all stand still for 40 s, a ping under way", (limit: string) => allStall(limit, 40_000, 4_000, 6_000)],
      ] as const)
    : []),
];

const began = performance.now();
const chosen = cases.filter(([name]) => only === undefined || new RegExp(only).test(name));
for (const limit of limits) {
  const results = await Promise.all(chosen.map(async ([name, run]) => [name, await run(limit).catch((error: unknown) => ({ error: String(error) }))] as const));
  console.log(`\n### limit ${limit}, ${process.platform}`);
  for (const [name, result] of results) {
    console.log(`${name}`);
    for (const [key, value] of Object.entries(result)) console.log(`    ${key}: ${value}`);
  }
}
for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
await Promise.all(children.map((child) => child.exited));
for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
console.log(`\nended after ${seconds(began)} s`);
process.exit(0);
