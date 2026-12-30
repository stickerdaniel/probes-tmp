import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { type Event, finish, lanes, quiet, quietTurns, type Row, until } from "./lib.ts";

const windows = process.platform === "win32";
const size = 4096;

const run = async (writer: "stream" | "pipe", onMarker: "exit" | "live") => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "shim-"));
  const log = path.join(folder, "log");
  fs.writeFileSync(log, "");
  const address = windows ? `\\\\.\\pipe\\measure-${crypto.randomUUID()}` : path.join(folder, "s");
  const server = net.createServer();
  let gone = false;
  const linked = new Promise<net.Socket>((resolve) =>
    server.once("connection", (socket) => {
      socket.on("error", () => undefined);
      socket.on("close", () => (gone = true));
      socket.resume();
      resolve(socket);
    }),
  );
  await new Promise<void>((resolve) => server.listen(address, () => resolve()));
  const quoted = (script: string) => `"${process.execPath}" "${path.join(import.meta.dir, script)}"`;
  const line = `${quoted("shim-child.ts")} | ${quoted("shim-reader.ts")}`;
  const env = { ...process.env, MEASURE: JSON.stringify({ folder, log, address, writer, onMarker }) };
  const shell = windows ? spawn("cmd.exe", ["/d", "/s", "/c", `"${line}"`], { env, stdio: ["ignore", "ignore", "inherit"], windowsVerbatimArguments: true }) : spawn("/bin/sh", ["-c", line], { env, stdio: ["ignore", "ignore", "inherit"] });
  let over = false;
  shell.on("exit", () => (over = true));
  const events = (): Event[] => fs.readFileSync(log, "utf8").split("\n").filter((text) => text.endsWith("}")).map((text) => JSON.parse(text));
  const waiting = () => {
    const last = events().filter(({ e }) => e === "tick").slice(-quietTurns);
    return last.length === quietTurns && Number(last[0]?.["finished"]) > 0 && last.every(({ finished }) => finished === last[0]?.["finished"]) && Number(last[0]?.["started"]) === Number(last[0]?.["finished"]) + size;
  };
  const stoodStill = await until(waiting);
  const link = await linked;
  const frame = new Uint8Array(9);
  frame[0] = 1;
  link.write(frame);
  const marked = () => events().find(({ e }) => e === "marker");
  const sawMarker = await until(() => marked() !== undefined);
  const endedUnread = onMarker === "exit" ? await until(() => gone) : undefined;
  const at = marked();
  fs.writeFileSync(path.join(folder, "read"), "");
  const read = () => (fs.existsSync(path.join(folder, "got")) ? Number(fs.readFileSync(path.join(folder, "got"), "utf8")) : 0);
  const started = Number(at?.["started"]);
  if (onMarker === "live") await until(() => read() >= started);
  else await until(() => fs.existsSync(path.join(folder, "end")));
  await quiet(read);
  const got = read();
  const seen = { stoodStill, sawMarker, ...(endedUnread === undefined ? {} : { endedUnread }), started, finished: Number(at?.["finished"]), taken: Number(at?.["taken"]), got };
  link.end();
  await until(() => over);
  link.destroy();
  server.close();
  fs.rmSync(folder, { recursive: true, force: true });
  return seen;
};

const writers = windows ? (["pipe", "stream"] as const) : (["stream"] as const);
const runs = 5;
const cases = writers.flatMap((writer) => (["exit", "live"] as const).map((onMarker) => ({ writer, onMarker })));
const results = await lanes(cases.flatMap(({ writer, onMarker }) => Array.from({ length: runs }, () => () => run(writer, onMarker))), 5);
finish("shim", cases.map(({ writer, onMarker }, index): Row => {
  const own = results.slice(index * runs, (index + 1) * runs);
  const exits = onMarker === "exit";
  const most = (seen: (typeof own)[number]) => (writer === "pipe" ? seen.taken : seen.started - 1);
  return {
    name: exits ? `writer ${writer}: with a client that does not read the loop runs on, sees the marker, and process.exit loses the waiting piece` : `writer ${writer}: without the exit the waiting piece leaves later`,
    kind: exits ? "must" : "control",
    seen: own,
    holds: own.every((seen) => seen.stoodStill && seen.sawMarker && (exits ? seen.endedUnread === true && seen.got >= seen.finished && seen.got <= most(seen) : seen.got >= seen.started)),
  };
}));
