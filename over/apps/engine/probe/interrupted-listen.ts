import net from "node:net";
import { Context, Deferred, Effect, Stream } from "effect";
import { HttpServerResponse } from "effect/http";

const mib = 1024 * 1024;
const late = 0x62;

const run = async (first: number, ends: boolean) => {
  const end = Deferred.makeUnsafe<void>();
  let given = 0;
  const pieces = Stream.concat(
    Stream.fromIterable([new Uint8Array(first).fill(0x61), ...Array.from({ length: 30 }, () => new Uint8Array(300).fill(late))]).pipe(Stream.tap((piece) => Effect.sync(() => (given += piece.length)))),
    Stream.never,
  );
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 0, fetch: () => HttpServerResponse.toWeb(HttpServerResponse.stream(Stream.interruptWhen(pieces, Deferred.await(end))), { context: Context.empty() }) });
  const socket = net.connect({ host: "127.0.0.1", port: server.port ?? 0 });
  let body = 0;
  let updates = 0;
  let tail = "";
  let closed = "";
  socket.on("data", (chunk) => {
    body += chunk.length;
    for (const byte of chunk) if (byte === late) updates += 1;
    tail = (tail + chunk.toString("latin1")).slice(-5);
  });
  socket.on("error", (error) => (closed ||= String(error)));
  socket.on("close", () => (closed ||= "close"));
  socket.pause();
  await new Promise<void>((resolve) => socket.once("connect", resolve));
  socket.write("GET / HTTP/1.1\r\nhost: a\r\n\r\n");
  const still = async (count: () => number) => {
    for (let last = count(), rounds = 0; rounds < 30; await Bun.sleep(10)) {
      const now = count();
      rounds = now === last ? rounds + 1 : 0;
      last = now;
    }
  };
  while (given === 0) await Bun.sleep(5);
  await still(() => given);
  if (ends) Deferred.doneUnsafe(end, Effect.void);
  await still(() => given);
  const readBefore = body;
  socket.resume();
  await still(() => body);
  console.log(JSON.stringify({ first, ends, given, readBefore, arrived: body, updates, orderly: tail === "0\r\n\r\n", closed }));
  socket.destroy();
  await server.stop(true);
};

for (const first of [300, 16 * mib]) for (const ends of [true, false]) await run(first, ends);
process.exit(0);
