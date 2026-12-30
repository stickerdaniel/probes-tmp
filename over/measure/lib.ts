import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

export const turnMs = 25;
export const quietTurns = 40;
export const hangTurns = 2400;
export const bodyByte = 0xaa;

export const turn = () => new Promise<void>((resolve) => setTimeout(resolve, turnMs));

export const until = async (done: () => boolean, turns = hangTurns) => {
  for (let count = 0; !done() && count < turns; count += 1) await turn();
  return done();
};

export const quiet = async (counter: () => number, enough: () => boolean = () => false) => {
  let last = counter();
  for (let still = 0; still < quietTurns && !enough(); ) {
    await turn();
    const now = counter();
    still = now === last ? still + 1 : 0;
    last = now;
  }
};

export type Event = { readonly e: string; readonly [key: string]: unknown };

export type Child = {
  readonly process: ChildProcess;
  readonly events: Event[];
  readonly named: (name: string) => Event[];
  readonly go: (name: string) => void;
  readonly end: () => Promise<void>;
};

const work = path.join(import.meta.dir, `work-${process.pid}`);

export const cleaned = () => fs.rmSync(work, { recursive: true, force: true });

export const child = (script: string, options: object): Child => {
  const folder = path.join(work, crypto.randomUUID());
  fs.mkdirSync(folder, { recursive: true });
  const running = spawn(process.execPath, [path.join(import.meta.dir, script), folder, JSON.stringify(options)], { stdio: ["ignore", "pipe", process.env["MEASURE_VERBOSE"] === undefined ? "ignore" : "inherit"] });
  const events: Event[] = [];
  let text = "";
  running.stdout!.on("data", (chunk) => {
    const lines = (text + String(chunk)).split("\n");
    text = lines.pop() ?? "";
    for (const line of lines) events.push(JSON.parse(line));
  });
  let over = false;
  running.on("exit", () => (over = true));
  return {
    process: running,
    events,
    named: (name) => events.filter(({ e }) => e === name),
    go: (name) => fs.writeFileSync(path.join(folder, name), ""),
    end: async () => {
      running.kill("SIGKILL");
      await until(() => over);
    },
  };
};

export const say = (event: Event) => void fs.writeSync(1, `${JSON.stringify(event)}\n`);

export const released = (folder: string, name: string) => fs.existsSync(path.join(folder, name));

export const freeze = (folder: string, name: string) => {
  while (!released(folder, name)) Bun.sleepSync(10);
};

export type Peer = { readonly socket: net.Socket; readonly body: () => number; readonly tail: () => string; readonly ended: () => string; readonly bytes: () => number };

export const connected = async (port: number): Promise<Peer> => {
  let body = 0;
  let bytes = 0;
  let tail = "";
  let ended = "";
  const socket = net.connect({ port, host: "127.0.0.1" });
  socket.on("error", (error: NodeJS.ErrnoException) => (ended ||= error.code ?? "error"));
  socket.on("end", () => (ended ||= "end"));
  socket.on("close", () => (ended ||= "close"));
  await new Promise<void>((resolve) => socket.once("connect", () => resolve()));
  socket.on("data", (chunk: Uint8Array) => {
    bytes += chunk.length;
    for (const byte of chunk) if (byte === bodyByte) body += 1;
    tail = (tail + Buffer.from(chunk.subarray(-16)).toString("latin1")).slice(-16);
  });
  socket.pause();
  return { socket, body: () => body, tail: () => tail, ended: () => ended, bytes: () => bytes };
};

export const get = (route: string, keep = true) => `GET ${route} HTTP/1.1\r\nHost: x\r\n${keep ? "" : "Connection: close\r\n"}\r\n`;

export type Row = { readonly name: string; readonly kind: "must" | "control" | "info"; readonly holds: boolean; readonly seen: object };

export const lanes = async <T>(jobs: ReadonlyArray<() => Promise<T>>, width: number) => {
  const waiting = jobs.map((job, index) => ({ job, index }));
  const results: T[] = [];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) results[next.index] = await next.job();
    }),
  );
  return results;
};

export const finish = (script: string, rows: ReadonlyArray<Row>) => {
  cleaned();
  for (const { name, kind, holds, seen } of rows) console.log(`${kind === "info" ? "INFO" : holds ? "ok  " : "BAD "} [${kind}] ${name} ${JSON.stringify(seen)}`);
  const bad = rows.filter(({ kind, holds }) => kind !== "info" && !holds);
  console.log(`${bad.length === 0 ? "PASS" : "FAIL"} ${script} on ${process.platform}-${process.arch}, Bun ${Bun.version}: ${rows.filter(({ kind }) => kind !== "info").length - bad.length} of ${rows.filter(({ kind }) => kind !== "info").length} rows`);
  process.exit(bad.length === 0 ? 0 : 1);
};
