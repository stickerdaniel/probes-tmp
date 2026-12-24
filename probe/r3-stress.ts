import { test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { Effect, Fiber, Option, Result } from "effect";
import { bytesOf, definition, destinationIn, installVendor, prepareDirectory, type Root, rootIn } from "./configurator-fixture.ts";
import { device, profilesOf } from "./r2-lib.ts";
import { Profiles } from "../src/profiles.ts";
const ids = ["claude-code", "codex-cli", "grok-build"] as const;
type Id = (typeof ids)[number];
const minutes = Number(process.env["MINUTES"] ?? 1);
const names = ["default", "home", "work", "team"];
const rnd = (n: number) => Math.floor(Math.random() * n);
const tag = (r: Result.Result<any, any>) => (Result.isSuccess(r) ? `${r.success.state}${r.success.reason ? `:${r.success.reason}` : ""}${r.success.withoutAccess ? "/withoutAccess" : ""}` : r.failure._tag);
const hasEntry = (where: Root, id: Id) => bytesOf(destinationIn(where, definition(id)))?.includes("ownmcp") === true;
const place = (label: string, vendor: boolean, fault = "none") => { const where = rootIn(label); for (const id of ids) prepareDirectory(where, definition(id)); if (vendor) { fs.writeFileSync(destinationIn(where, definition("claude-code")), '{"mcpServers":{"other":{"command":"x"}}}'); fs.writeFileSync(destinationIn(where, definition("codex-cli")), '[mcp_servers.other]\ncommand = "x"\n'); installVendor(where, "claude-code", { fault }); installVendor(where, "codex-cli", { fault }); } return where; };
const limited = <A, E, R>(work: Effect.Effect<A, E, R>) => Effect.map(Effect.timeoutOption(Effect.result(work), 60_000), (o) => (Option.isSome(o) ? tag(o.value as any) : "HANGS"));
type Log = { op: "connect" | "undo"; id: Id; profile?: string; others: boolean; start: number; end: number; outcome: string; cancelled: boolean };
const counts: Record<string, number> = {}; let bads = 0;
const bad = (what: string, detail: object) => { bads += 1; const k = `BAD ${what}`; counts[k] = (counts[k] ?? 0) + 1; if (counts[k]! <= 4) console.log(k, JSON.stringify(detail)); };
test("stress", async () => {
  const until = Date.now() + minutes * 60_000; let rounds = 0;
  while (Date.now() < until) {
    rounds += 1; const vendor = rnd(2) === 0; const where = place("st", vendor);
    const logs: Log[] = []; let stable = false; let clock = 0;
    const pause = (max: number) => Effect.suspend(() => (stable || rnd(3) === 0 ? Effect.void : Effect.sleep(rnd(max))));
    const final = await device(where, (client) => Effect.gen(function* () {
      for (const id of ids) if (rnd(2) === 0) yield* Effect.result(client["client connect"]({ client: id, others: true, ...(rnd(2) === 0 ? { profile: names[rnd(4)]! } : {}) }));
      const { connectionOf } = yield* Profiles;
      for (const name of [...names, ...ids]) if (rnd(3) === 0) { const c = yield* connectionOf(name); yield* Effect.forkDetach(Effect.result(c.during("refused")(Effect.sleep(rnd(500))))); }
      const run = Effect.gen(function* () {
        yield* Effect.sleep(rnd(vendor ? 250 : 40));
        const op = rnd(5) < 3 ? ("connect" as const) : ("undo" as const); const id = ids[rnd(rnd(2) === 0 ? 1 : 3)]!; const others = rnd(4) > 0; const profile = rnd(2) === 0 ? names[rnd(4)] : undefined;
        const log: Log = { op, id, others, ...(profile && op === "connect" ? { profile } : {}), start: ++clock, end: Infinity, outcome: "?", cancelled: rnd(8) === 0 }; logs.push(log);
        const fiber = yield* Effect.forkChild(limited(op === "connect" ? (client["client connect"]({ client: id, others, ...(profile === undefined ? {} : { profile }) }) as any) : (client["client undo"]({ client: id, others }) as any)));
        if (log.cancelled) { yield* Effect.sleep(rnd(vendor ? 120 : 8)); yield* Fiber.interrupt(fiber); return; }
        log.outcome = (yield* Fiber.join(fiber)) as string; log.end = ++clock;
      });
      yield* Effect.all(Array.from({ length: 3 + rnd(6) }, () => run), { concurrency: "unbounded" });
      yield* Effect.sleep(vendor ? 400 : 100);
      const state = yield* profilesOf(client); const entries = Object.fromEntries(ids.map((id) => [id, hasEntry(where, id)])); stable = true;
      const after: Record<string, string> = {}; for (const id of ids) after[id] = yield* limited(client["client connect"]({ client: id, others: true }));
      return { state, entries, after };
    }), { qualifies: () => Effect.andThen(pause(6), Effect.succeed(true)), answers: () => Effect.andThen(pause(20), Effect.sync(() => stable || rnd(4) > 0)), reached: () => pause(4) });
    const detail = () => ({ vendor, logs, ...final });
    for (const l of logs) counts[`${l.op} ${l.outcome}`] = (counts[`${l.op} ${l.outcome}`] ?? 0) + 1;
    if (logs.some((l) => l.outcome === "HANGS")) bad("hangs", detail());
    for (const [id, o] of Object.entries(final.after)) if (!/^(applied|already_registered|already_configured|client_managed)/u.test(o)) bad(`a later connect of ${id} gives ${o}`, detail());
    const real = (l: Log) => l.op === "undo" && l.outcome !== "InputInvalid";
    for (const c of logs.filter((l) => l.op === "connect" && !l.cancelled)) {
      const near = logs.filter((u) => u.op === "undo" && real(u) && u.start < c.end && u.end > c.start);
      if (c.outcome === "ConnectionEnded" && near.length === 0) bad("ConnectionEnded without an end", { c, ...detail() });
      const inside = logs.filter((u) => real(u) && !u.cancelled && u.id === c.id && u.start > c.start && u.end < c.end);
      if (inside.length > 0) { counts[`end inside: ${c.outcome}`] = (counts[`end inside: ${c.outcome}`] ?? 0) + 1; if (c.outcome !== "ConnectionEnded" && !c.outcome.endsWith("/withoutAccess") && c.outcome !== "InputInvalid") bad(`a whole end inside, answer ${c.outcome}`, { c, ...detail() }); }
    }
    for (const id of ids) {
      const own = logs.filter((l) => l.id === id); if (own.some((l) => l.cancelled) || own.length === 0) continue;
      const undos = own.filter(real); const connects = own.filter((l) => l.op === "connect");
      if (connects.some((c) => /^(applied|already_registered)$/u.test(c.outcome) && undos.every((u) => u.start < c.start)) && !final.entries[id]) bad("the entry of the last connect is gone", { id, ...detail() });
      const last = own.at(-1)!; if (real(last) && /^(removed|already_absent)/u.test(last.outcome) && connects.every((c) => c.end < last.start || c.outcome !== "applied/withoutAccess") && final.entries[id]) bad("the entry is there after the last undo", { id, ...detail() });
    }
    fs.rmSync(where.root, { recursive: true, force: true });
  }
  console.log("RESULT stress", rounds, bads, JSON.stringify(counts, Object.keys(counts).sort(), 1));
}, 3_600_000);
for (const fault of ["none", "breaks", "loses", "lies"]) for (const id of ["claude-code", "codex-cli"] as const) for (const first of ["registered", "older"] as const) test(`sweep ${fault} ${id} ${first}`, async () => {
  const seen: Record<string, number> = {};
  for (let at = 0; at < Number(process.env["SWEEP"] ?? 60); at += 1) {
    const where = place("sw", true, first === "registered" ? "none" : fault); const file = destinationIn(where, definition(id));
    const out = await device(where, (client) => Effect.gen(function* () {
      if (first === "registered") { yield* Effect.result(client["client connect"]({ client: id, profile: "work" })); installVendor(where, id, { fault }); }
      const c = yield* Effect.forkChild(limited(client["client connect"]({ client: id, profile: "home", others: true })));
      if (at < 30) for (let n = 0; n < at; n += 1) yield* Effect.yieldNow; else yield* Effect.sleep((at - 29) * 4);
      const u = yield* limited(client["client undo"]({ client: id, others: true })); const connect = yield* Fiber.join(c); const state = yield* profilesOf(client);
      return `connect ${connect} | undo ${u} | entry ${hasEntry(where, id)} | work ${state["work"]} home ${state["home"]}`;
    }), { qualifies: () => Effect.as(Effect.sleep(8), true), answers: () => Effect.as(Effect.sleep(20), true) });
    seen[out] = (seen[out] ?? 0) + 1; void file; fs.rmSync(where.root, { recursive: true, force: true });
  }
  for (const [k, n] of Object.entries(seen)) console.log("SWEEP", fault, id, first, n, k);
}, 900_000);
