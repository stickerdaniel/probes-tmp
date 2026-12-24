import { test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { Effect, Fiber, Result } from "effect";
import { bytesOf, definition, destinationIn, prepareDirectory, rootIn } from "./configurator-fixture.ts";
import { device, profilesOf } from "./r2-lib.ts";
import { Profiles } from "../src/profiles.ts";

const ids = ["claude-code", "codex-cli", "grok-build"] as const;
const minutes = Number(process.env["MINUTES"] ?? 8);
const names = ["default", "claude-code", "work", "team"];
const rnd = (n: number) => Math.floor(Math.random() * n);
const tag = (r: Result.Result<any, any>) => (Result.isSuccess(r) ? `${r.success.state}${r.success.withoutAccess ? "/withoutAccess" : ""}` : r.failure._tag);
type Log = { op: "connect" | "undo"; id: (typeof ids)[number]; profile?: string; others: boolean; start: number; end: number; outcome: string; cancelled: boolean };

test("stress", async () => {
  const until = Date.now() + minutes * 60_000; let rounds = 0; const counts: Record<string, number> = {}; let bads = 0;
  const bad = (what: string, detail: object) => { bads += 1; counts[`BAD ${what}`] = (counts[`BAD ${what}`] ?? 0) + 1; if (counts[`BAD ${what}`]! <= 4) console.log("BAD", what, JSON.stringify(detail)); };
  while (Date.now() < until) {
    rounds += 1;
    const where = rootIn("st"); for (const id of ids) prepareDirectory(where, definition(id));
    const file = path.join(where.data, "profiles.json");
    const logs: Log[] = []; let stable = false; let clock = 0;
    const pause = (max: number) => Effect.suspend(() => (stable ? Effect.void : Effect.sleep(rnd(max))));
    const final = await device(where, (client) => Effect.gen(function* () {
      for (const id of ids) if (rnd(2) === 0) yield* Effect.result(client["client connect"]({ client: id, others: true, ...(rnd(2) === 0 ? { profile: names[rnd(4)]! } : {}) }));
      for (const id of ids) if (rnd(3) === 0) yield* Effect.result(client["client undo"]({ client: id, others: true }));
      const run = Effect.gen(function* () {
        yield* Effect.sleep(rnd(40));
        const op = rnd(5) < 3 ? "connect" as const : "undo" as const; const id = ids[rnd(3)]!; const others = rnd(4) > 0; const profile = rnd(2) === 0 ? names[rnd(4)] : undefined;
        const log: Log = { op, id, others, ...(profile && op === "connect" ? { profile } : {}), start: ++clock, end: Infinity, outcome: "?", cancelled: rnd(5) === 0 };
        logs.push(log);
        const fiber = yield* Effect.forkChild(Effect.result(op === "connect" ? client["client connect"]({ client: id, others, ...(profile === undefined ? {} : { profile }) }) as any : client["client undo"]({ client: id, others }) as any));
        if (log.cancelled) { yield* Effect.sleep(rnd(8)); yield* Fiber.interrupt(fiber); return; }
        const r = yield* Fiber.join(fiber) as any; log.end = ++clock; log.outcome = tag(r as any);
      });
      yield* Effect.all(Array.from({ length: 3 + rnd(5) }, () => run), { concurrency: "unbounded" });
      yield* Effect.sleep(150);
      const state = yield* profilesOf(client);
      const saved = (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { profiles: [{ id: "default" }] }) as any;
      const savedState = Object.fromEntries(saved.profiles.map((p: any) => [p.id, p.disconnected === true ? "closed" : "open"]));
      const connectedNow = saved.connected ?? {}; const chosen = saved.chosen ?? {};
      stable = true;
      const after: Record<string, string> = {};
      for (const id of ids) after[id] = tag((yield* Effect.timeoutOption(Effect.result(client["client connect"]({ client: id, others: true })), 5000)).pipe((o: any) => o._tag === "Some" ? o.value : Result.fail({ _tag: "HANGS" })) as any);
      return { state, savedState, connectedNow, chosen, after };
    }), { qualifies: () => Effect.andThen(pause(6), Effect.succeed(true)), answers: () => Effect.andThen(pause(12), Effect.sync(() => stable || rnd(4) > 0)), reached: () => pause(3) });
    const detail = () => ({ logs, ...final });
    for (const l of logs) counts[`${l.op} ${l.outcome}`] = (counts[`${l.op} ${l.outcome}`] ?? 0) + 1;
    if (JSON.stringify(final.state) !== JSON.stringify(final.savedState)) bad("memory and file differ", detail());
    for (const [id, o] of Object.entries(final.after)) if (!["applied", "already_registered", "already_configured", "client_managed"].includes(o)) bad(`a later connect gives ${o}`, detail());
    const good = (l: Log) => l.op === "undo" && l.outcome !== "?" && !["InputInvalid"].includes(l.outcome);
    for (const c of logs.filter((l) => l.op === "connect")) {
      const overlapping = logs.filter((u) => u.op === "undo" && u.start < c.end && u.end > c.start && !(u.outcome === "InputInvalid"));
      if (c.outcome === "ConnectionEnded" && overlapping.length === 0) bad("ConnectionEnded without an end", { c, ...detail() });
      const later = logs.filter((u) => good(u) && u.id === c.id && u.start > c.start && u.end < c.end);
      if (later.length > 0 && !["ConnectionEnded", "applied/withoutAccess", "?"].includes(c.outcome) && !c.cancelled) { const own = c.outcome; if (!["InstalledCommandFailed", "InputInvalid"].includes(own)) bad(`connect with a whole end inside answers ${own}`, { c, later, ...detail() }); else counts[`note: ${own} with an end inside`] = (counts[`note: ${own} with an end inside`] ?? 0) + 1; }
    }
    for (const id of ids) {
      const undos = logs.filter((l) => good(l) && l.id === id); if (undos.length === 0) continue;
      const last = undos.reduce((a, b) => (b.start > a.start ? b : a));
      if (logs.some((l) => l.op === "connect" && l.id === id && l.end > last.start && l.start > last.start)) continue;
      if ((final.connectedNow[id] ?? [final.chosen[id] ?? id]).some((p: string) => final.state[p] === "open")) bad("an ended assistant is connected", { id, ...detail() });
    }
    const lastUndo = Math.max(0, ...logs.filter((l) => good(l)).map((l) => l.start));
    for (const u of logs.filter((l) => good(l))) if (!logs.some((l) => l.op === "connect" && l.start > u.start)) {
      const p = final.chosen[u.id] ?? u.id; if (final.state[p] === "open" && !logs.some((l) => l.op === "connect" && l.id !== u.id)) bad("the profile is open after the last end", { u, ...detail() });
    }
    for (const id of ids) { const text = bytesOf(destinationIn(where, definition(id))); void text; }
    fs.rmSync(where.root, { recursive: true, force: true });
  }
  console.log("RESULT stress", rounds, bads, JSON.stringify(counts, Object.keys(counts).sort(), 1));
}, 3_600_000);

test("a connect after an end that still waits for a call", async () => {
  for (const cancel of [false, true]) {
    const where = rootIn("wt"); prepareDirectory(where, definition("codex-cli"));
    const file = destinationIn(where, definition("codex-cli"));
    const out = await device(where, (client) => Effect.gen(function* () {
      yield* Effect.result(client["client connect"]({ client: "codex-cli" }));
      const connection = yield* (yield* Profiles).connectionOf("codex-cli");
      yield* Effect.forkDetach(Effect.result(connection.during("refused")(Effect.sleep(1500))));
      const undoing = yield* Effect.forkChild(Effect.result(client["client undo"]({ client: "codex-cli" })));
      yield* Effect.sleep(300);
      if (cancel) yield* Fiber.interrupt(undoing);
      const c = tag(yield* Effect.result(client["client connect"]({ client: "codex-cli" })));
      const entryThen = bytesOf(file)?.includes("ownmcp-stdio") === true;
      const u = cancel ? "cancelled" : tag((yield* Fiber.join(undoing)) as any);
      yield* Effect.sleep(2000);
      return { connect: c, entryThen, undo: u, entryAtEnd: bytesOf(file)?.includes("ownmcp-stdio") === true, state: (yield* profilesOf(client))["codex-cli"] };
    }), { qualifies: () => Effect.succeed(true) });
    console.log("RESULT late undo", JSON.stringify({ cancel, ...out }));
  }
}, 60_000);
