import { child, connected, finish, get, lanes, quiet, type Row, until } from "./lib.ts";

const source = process.argv[2] === "direct" ? "direct" : "pull";

const started = async (options: object) => {
  const server = child("http-server.ts", { ...options, source });
  await until(() => server.named("port").length > 0);
  const peer = await connected(Number(server.named("port")[0]?.["port"]));
  peer.socket.write(get("/"));
  return { server, peer };
};

const chunkedEnd = "0\r\n\r\n";

const ended = async (options: object, signal: "ended" | "asked") => {
  const { server, peer } = await started(options);
  const came = await until(() => server.named(signal).length > 0);
  const given = Number(server.named(signal)[0]?.["given"]);
  const openBeforeTheClientReads = server.named(signal)[0]?.["open"];
  peer.socket.resume();
  await quiet(peer.body);
  const inSystem = peer.body();
  server.go("go-end");
  const finished = () => peer.ended() !== "" || peer.tail().endsWith(chunkedEnd);
  const over = await until(finished);
  await quiet(peer.body);
  const seen = { came, given, openBeforeTheClientReads, inSystem, afterRelease: peer.body() - inSystem, dropped: given - peer.body(), over, end: peer.ended() === "" ? "open" : peer.ended(), wholeBodySaid: peer.tail().endsWith(chunkedEnd) };
  await server.end();
  peer.socket.destroy();
  return seen;
};

const left = async (options: object, how: "destroy" | "reset", signal: "ended" | "asked") => {
  const { server, peer } = await started(options);
  const came = await until(() => server.named(signal).length > 0);
  if (how === "reset") peer.socket.resetAndDestroy();
  else peer.socket.destroy();
  await until(() => server.named("cancel").length + server.named("abort").length > 0);
  await quiet(() => server.events.length);
  const seen = { came, cancels: server.named("cancel").length, aborts: server.named("abort").length };
  await server.end();
  return seen;
};

const large = 16 * 1024 * 1024;
const largeBody = "one piece of 16 MiB";
const small = { count: 30, size: 300 };
const errored: ReadonlyArray<readonly [string, object]> = [
  ["a large body in pieces of 65,536 bytes", { piece: 65_536 }],
  [largeBody, { piece: large }],
  ["pieces of 300 bytes until Bun stops asking", { piece: 300 }],
  ["30 pieces of 300 bytes behind a full connection", { piece: 65_536, pushed: small }],
];
type Outcome = { readonly ended?: Awaited<ReturnType<typeof ended>>; readonly left?: Awaited<ReturnType<typeof left>> };
type Case = { readonly name: string; readonly kind: Row["kind"]; readonly run: () => Promise<Outcome>; readonly holds: (outcome: Outcome) => boolean; readonly once?: (outcome: Outcome) => boolean };
const cases: ReadonlyArray<Case> = [
  ...errored.map(([name, options]): Case => ({
    name: `error drops what Bun holds: ${name}`,
    kind: "must",
    run: async () => ({ ended: await ended({ ...options, atStuck: "error" }, "ended") }),
    holds: ({ ended: seen }) => seen !== undefined && seen.came && seen.over && seen.openBeforeTheClientReads === 0 && seen.afterRelease === 0 && seen.dropped > 0 && !seen.wholeBodySaid,
  })),
  ...errored.map(([name, options]): Case => ({
    name: `a plain close delivers it: ${name}`,
    kind: "control",
    run: async () => ({ ended: await ended({ ...options, atStuck: "close" }, "ended") }),
    holds: ({ ended: seen }) => seen !== undefined && seen.came && seen.dropped === 0 && seen.wholeBodySaid,
    ...(name === largeBody ? { once: ({ ended: seen }: Outcome) => seen !== undefined && seen.afterRelease > 0 } : {}),
  })),
  {
    name: "30 pieces of 300 bytes alone, error at the question after the last one",
    kind: "must",
    run: async () => ({ ended: await ended({ piece: 300, limit: 9_000, atLimit: "error" }, "asked") }),
    holds: ({ ended: seen }) => seen !== undefined && seen.came && seen.over && seen.afterRelease === 0 && !seen.wholeBodySaid,
  },
  ...(["destroy", "reset"] as const).flatMap((how): Case[] => [
    { name: `the end is told when the client leaves (${how}) while Bun holds bytes`, kind: "must", run: async () => ({ left: await left({ piece: 65_536, atStuck: "stay" }, how, "ended") }), holds: ({ left: seen }) => seen !== undefined && seen.came && (source === "direct" ? seen.cancels + seen.aborts > 0 : seen.cancels === 1) },
    { name: `the end is told when the client leaves (${how}) while nothing waits`, kind: "must", run: async () => ({ left: await left({ piece: 300, limit: 300, atLimit: "stay" }, how, "asked") }), holds: ({ left: seen }) => seen !== undefined && seen.came && (source === "direct" ? seen.cancels + seen.aborts > 0 : seen.cancels === 1) },
  ]),
];
const runs = 4;
const results = await lanes(cases.flatMap(({ run }) => Array.from({ length: runs }, () => run)), 8);
finish(`http-error ${source}`, cases.map(({ name, kind, holds, once = () => true }, index): Row => {
  const own = results.slice(index * runs, (index + 1) * runs);
  return { name, kind, holds: own.every(holds) && own.some(once), seen: own.map((outcome) => outcome.ended ?? outcome.left) };
}));
