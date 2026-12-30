import { child, connected, finish, get, lanes, quiet, type Row, turn, until } from "./lib.ts";

type Sample = { readonly at: string; readonly given: number; readonly missing: number; readonly held: number; readonly arrivedLater: boolean };

const source = process.argv[2] === "direct" ? "direct" : "pull";

const opened = async (options: object) => {
  const server = child("http-server.ts", { ...options, source });
  await until(() => server.named("port").length > 0);
  const peer = await connected(Number(server.named("port")[0]?.["port"]));
  peer.socket.write(get("/"));
  return { server, peer };
};

const drained = async ({ peer }: Awaited<ReturnType<typeof opened>>, enough: number) => {
  peer.socket.resume();
  await quiet(peer.body, () => peer.body() >= enough);
  return peer.body();
};

const stream = async (piece: number, rounds: ReadonlyArray<"nothing-read" | "margin" | "last">, last?: number): Promise<Sample[]> => {
  const run = await opened({ first: 5_000, piece, rounds, ...(last === undefined ? {} : { last }) });
  const { server, peer } = run;
  const samples: Sample[] = [];
  for (const [round, kind] of rounds.entries()) {
    const at = (name: string) => server.named(name).find((event) => event["round"] === round);
    if (kind === "nothing-read") {
      if (!(await until(() => at("stuck") !== undefined))) throw new Error(`round ${round} never stood still`);
      const { given, before } = at("stuck")!;
      const got = await drained(run, Number(given));
      peer.socket.pause();
      server.go(`go-${round}`);
      samples.push({ at: kind, given: Number(before), missing: Math.max(0, Number(before) - got), held: Number(given) - got, arrivedLater: true });
      continue;
    }
    if (!(await until(() => at("margin") !== undefined))) throw new Error(`round ${round} never stood still`);
    for (let steps = 0; at("asked") === undefined && steps < 2400; steps += 1) {
      const before = peer.bytes();
      peer.socket.resume();
      await until(() => peer.bytes() > before, 2);
      peer.socket.pause();
      await turn();
    }
    const asked = at("asked");
    if (asked === undefined) throw new Error(`round ${round} brought no question`);
    const given = Number(asked["given"]);
    const got = await drained(run, given);
    server.go(`go-${round}`);
    const arrivedLater = await until(() => peer.body() >= given);
    peer.socket.pause();
    samples.push({ at: kind, given, missing: Math.max(0, given - got), held: 0, arrivedLater });
  }
  await server.end();
  peer.socket.destroy();
  return samples;
};

const single = async (size: number): Promise<Sample[]> => {
  const run = await opened({ piece: size, limit: size, atLimit: "freeze" });
  await until(() => run.server.named("asked").length > 0);
  const got = await drained(run, size);
  run.server.go("go-end");
  const arrivedLater = await until(() => run.peer.body() >= size);
  await run.server.end();
  run.peer.socket.destroy();
  return [{ at: "whole body", given: size, missing: size - got, held: 0, arrivedLater }];
};

const runs = 4;
const four = ["nothing-read", "margin", "margin", "nothing-read"] as const;
const cases: ReadonlyArray<{ readonly name: string; readonly kind: Row["kind"]; readonly run: () => Promise<Sample[]> }> = [
  { name: "pieces of 65,536 bytes", kind: "must", run: () => stream(65_536, four) },
  { name: "pieces of 32,768 bytes", kind: "must", run: () => stream(32_768, four) },
  { name: "a long body, last piece 65,536 bytes", kind: "must", run: () => stream(65_536, ["last", "last", "last"], 65_536) },
  { name: "a long body, last piece 32,768 bytes", kind: "must", run: () => stream(65_536, ["last", "last", "last"], 32_768) },
  { name: "a body of 32,768 bytes", kind: "must", run: () => single(32_768) },
  { name: "a body of 14,000 bytes", kind: "control", run: () => single(14_000) },
  { name: "a long body, last piece 14,000 bytes", kind: "control", run: () => stream(65_536, ["last", "last", "last"], 14_000) },
  { name: "pieces of 14,000 bytes, the client reads nothing", kind: "control", run: () => stream(14_000, ["nothing-read", "nothing-read"]) },
  { name: "a body of 16,384 bytes", kind: "info", run: () => single(16_384) },
  { name: "a body of 16,385 bytes", kind: "info", run: () => single(16_385) },
  { name: "pieces of 16,384 bytes, the client reads nothing", kind: "info", run: () => stream(16_384, ["nothing-read", "nothing-read"]) },
  { name: "pieces of 16,385 bytes, the client reads nothing", kind: "info", run: () => stream(16_385, ["nothing-read", "nothing-read"]) },
];

const results = await lanes(cases.flatMap(({ run }) => Array.from({ length: runs }, () => () => run().catch((error: unknown) => String(error)))), 8);
const rows = cases.map(({ name, kind }, index): Row => {
  const own = results.slice(index * runs, (index + 1) * runs);
  const failures = own.filter((result) => typeof result === "string");
  const samples = own.flatMap((result) => (typeof result === "string" ? [] : result));
  const early = samples.filter(({ missing }) => missing > 0);
  const full = samples.filter(({ held }) => held > 0).length;
  const seen = { questions: samples.length, early: early.length, mostMissing: Math.max(0, ...early.map(({ missing }) => missing)), stoodStillWithBytesInBun: `${full} of ${samples.filter(({ at }) => at === "nothing-read").length}`, arrivedAfterRelease: early.every(({ arrivedLater }) => arrivedLater), ...(failures.length === 0 ? {} : { failures }) };
  const powered = samples.filter(({ at }) => at === "nothing-read").length === 0 || full > 0;
  return { name, kind, seen, holds: failures.length === 0 && (kind === "must" ? early.length === 0 && powered : early.length > 0) };
});
finish(`http-question ${source}`, rows);
