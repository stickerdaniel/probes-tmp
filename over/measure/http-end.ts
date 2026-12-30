import { child, connected, finish, get, hangTurns, lanes, quiet, type Row, until } from "./lib.ts";

const mib = 1024 * 1024;

const run = async (total: number, kind: "stream" | "callback", how: "close" | "keep", heldFirst: boolean) => {
  const server = child("end-server.ts", { total, kind });
  await until(() => server.named("port").length > 0);
  const peer = await connected(Number(server.named("port")[0]?.["port"]));
  peer.socket.write(get("/", how === "keep"));
  if (heldFirst) await until(() => false, 40);
  peer.socket.resume();
  const whole = await until(() => peer.body() >= total);
  let over: boolean;
  if (how === "keep") {
    await until(() => peer.tail().endsWith("0\r\n\r\n"));
    peer.socket.write(get("/again"));
    over = await until(() => peer.tail().endsWith("again"));
  } else over = await until(() => peer.ended() !== "", kind === "callback" ? 200 : hangTurns);
  await quiet(peer.body);
  const seen = { whole, exact: peer.body() === total, over, end: peer.ended() === "" ? "open" : peer.ended(), cancels: server.named("cancel").length };
  await server.end();
  peer.socket.destroy();
  return seen;
};

const sizes = [1, 5, 6, 30];
const jobs = [
  ...sizes.flatMap((size) =>
    (["close", "keep"] as const).flatMap((how) =>
      [false, true].map((heldFirst) => ({ name: `a stream body of ${size} MiB ends, ${how === "close" ? "and its connection closes" : "and the connection answers again"}${heldFirst ? ", the client reads late" : ""}`, kind: "must" as const, run: () => run(size * mib + 5_000, "stream", how, heldFirst) })),
    ),
  ),
  ...sizes.map((size) => ({ name: `node:http, socket.end() in the callback of the last write, ${size} MiB (known fault on Windows from 5 MiB)`, kind: "info" as const, run: () => run(size * mib, "callback", "close", false) })),
];
const results = await lanes(jobs.map((job) => job.run), 6);
finish("http-end", jobs.map(({ name, kind }, index): Row => {
  const seen = results[index]!;
  return { name, kind, seen, holds: seen.whole && seen.exact && seen.over && seen.cancels === 0 };
}));
