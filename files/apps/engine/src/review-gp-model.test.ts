import { expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import promises from "node:fs/promises";
import path from "node:path";
import { Clock, Deferred, Effect, Exit, Fiber, Layer } from "effect";
import { accountsOf } from "../test/admission-seams.ts";
import { noEdit } from "../test/grants.ts";
import { scratch } from "../test/harness.ts";
import { moving } from "../test/tailscale-route/issuer.ts";
import { PlatformTools } from "./admission.ts";
import * as gate from "./gate.ts";
import * as lostwake from "./review-gp-gate-lostwake.ts";
import * as early from "./review-gp-gate-early.ts";
import * as noholder from "./review-gp-gate-noholder.ts";
import { fencedFor } from "./policy.ts";
import { actingAs, desktop, freshGrant, layerProfiles, owner, Profiles, revisionOf, stdio } from "./profiles.ts";

const random = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const twin = "abcdefghijklmnopqrstuv";
const principals: ReadonlyArray<any> = [
  { entry: "desktop" }, stdio("desktop"), stdio("default"), stdio(twin), stdio("tailscale"),
  { entry: "tailscale", issuer: "https://a.b.ts.net", clientId: twin }, { entry: "tailscale", issuer: "https://a.c.ts.net", clientId: twin }, { entry: "tailscale", issuer: "https://a.b.ts.net:443", clientId: twin },
];

const modelled = async (made: typeof gate, rounds: number) => {
  const problems = new Map<string, number>();
  const problem = (what: string) => void problems.set(what, (problems.get(what) ?? 0) + 1);
  let entered = 0, stopped = 0;
  for (let round = 0; round < rounds; round++) {
    const next = random(round + 7);
    const lines = new Map<string, gate.Line>();
    const authority = made.makeGate(lines);
    type Waiting = { readonly at: number; readonly exclusive: boolean; gone: boolean };
    const state = principals.map(() => ({ shared: 0, exclusive: false, waiting: [] as Waiting[] }));
    const blocked = round % principals.length;
    const done = await Effect.runPromise(Effect.gen(function* () {
      const [release, held] = [Deferred.makeUnsafe<void>(), Deferred.makeUnsafe<void>()];
      const holder = yield* Effect.forkChild(authority[next() < 0.5 ? "holding" : "changing"](principals[blocked])(Effect.andThen(Deferred.succeed(held, undefined), Deferred.await(release))), { startImmediately: true });
      yield* Deferred.await(held);
      const fibers: Array<{ readonly which: number; readonly fiber: Fiber.Fiber<any, any>; readonly mine: Waiting }> = [];
      for (let i = 0; i < 80; i++) {
        const which = next() < 0.6 ? Math.floor(next() * principals.length) : (blocked + 1) % principals.length;
        const exclusive = next() < 0.35;
        const own = state[which]!;
        const mine: Waiting = { at: i, exclusive, gone: false };
        own.waiting.push(mine);
        const [turns, end, slow] = [Math.floor(next() * 6), next(), next() < 0.1];
        const body = Effect.gen(function* () {
          entered += 1;
          if (own.exclusive || (exclusive && own.shared > 0)) problem("two sides at once");
          if (own.waiting.some((w) => w !== mine && !w.gone && w.at < mine.at && (w.exclusive || exclusive))) problem("a later one passes");
          mine.gone = true;
          if (exclusive) own.exclusive = true; else own.shared += 1;
          const leave = Effect.sync(() => { if (exclusive) own.exclusive = false; else own.shared -= 1; });
          yield* Effect.ensuring(Effect.gen(function* () {
            for (let t = 0; t < turns; t++) yield* Effect.yieldNow;
            if (slow) yield* Effect.sleep(1);
            if (end < 0.1) return yield* Effect.fail("failed");
            if (end < 0.15) return yield* Effect.die("died");
          }), leave);
        });
        const fiber = yield* Effect.forkChild(Effect.ensuring(authority[exclusive ? "changing" : "holding"](principals[which])(body), Effect.sync(() => void (mine.gone = true))) as Effect.Effect<any, any>, { startImmediately: true });
        fibers.push({ which, fiber, mine });
        if (next() < 0.3) {
          const victim = fibers[Math.floor(next() * fibers.length)]!;
          victim.mine.gone = true;
          stopped += 1;
          yield* Effect.forkChild(Fiber.interrupt(victim.fiber), { startImmediately: true });
        }
        if (next() < 0.3) yield* Effect.yieldNow;
        for (const line of lines.values()) {
          const head = line.queue[0];
          if (head !== undefined && !line.exclusive && (!head.exclusive || line.shared === 0)) problem("a waiter that may enter stays in line");
        }
      }
      const others = yield* Effect.timeoutOption(Effect.forEach(fibers.filter(({ which }) => which !== blocked), ({ fiber }) => Fiber.await(fiber), { concurrency: "unbounded" }), 3000);
      if (others._tag === "None") problem("another principal waits for the blocked one, or a wake is lost");
      yield* Deferred.succeed(release, undefined);
      const all = yield* Effect.timeoutOption(Effect.forEach([holder, ...fibers.map(({ fiber }) => fiber)], Fiber.await, { concurrency: "unbounded" }), 3000);
      if (all._tag === "None") problem("a waiter is never woken");
      else if (lines.size > 0) problem("a line is left");
      return all._tag === "Some";
    }));
    if (!done && rounds < 100) break;
  }
  return { entered, stopped, problems: Object.fromEntries(problems) };
};

const again = async (made: typeof gate) => {
  const authority = made.makeGate(new Map());
  const work = stdio("work");
  return Effect.runPromise(Effect.gen(function* () {
    const settle = Effect.forEach(Array.from({ length: 50 }), () => Effect.yieldNow, { discard: true });
    const log: string[] = [];
    const [release, first] = [Deferred.makeUnsafe<void>(), Deferred.makeUnsafe<void>()];
    const side = (label: string, end: Effect.Effect<void>) => Effect.andThen(Effect.sync(() => void log.push(`${label} in`)), Effect.ensuring(end, Effect.sync(() => void log.push(`${label} out`))));
    const write = yield* Effect.forkChild(authority.holding(work)(side("write", Deferred.await(release))), { startImmediately: true });
    const read = yield* Effect.forkChild(authority.holding(work)(side("read", Deferred.await(first))), { startImmediately: true });
    yield* Deferred.succeed(first, undefined);
    yield* Fiber.join(read);
    const left = yield* Effect.forkChild(authority.changing(work)(side("save that is left", Effect.void)), { startImmediately: true });
    yield* settle;
    yield* Fiber.interrupt(left);
    const save = yield* Effect.forkChild(authority.changing(work)(side("next save", Effect.void)), { startImmediately: true });
    yield* settle;
    const whileItRuns = [...log];
    yield* Deferred.succeed(release, undefined);
    yield* Effect.forEach([write, save], Fiber.join);
    return whileItRuns;
  }));
};

test("REVIEW AGAIN a save after one that was left still waits for the running write", async () => {
  const seen = { head: await again(gate), early: await again(early as typeof gate), noholder: await again(noholder as typeof gate) };
  console.log(`AGAIN ${JSON.stringify(seen)}`);
  expect({ head: seen.head, early: seen.early.includes("next save in"), noholder: seen.noholder.join().includes("save") }).toEqual({ head: ["write in", "read in", "read out"], early: true, noholder: true });
});

test("REVIEW GATE MODEL", async () => {
  const head = await modelled(gate, 600);
  console.log(`GATE head ${JSON.stringify(head)}`);
  const controls = { lostwake: await modelled(lostwake as typeof gate, 30), early: await modelled(early as typeof gate, 30), noholder: await modelled(noholder as typeof gate, 30) };
  console.log(`GATE controls ${JSON.stringify(controls)}`);
  expect({ head: head.problems, red: Object.values(controls).map(({ problems }) => Object.keys(problems).length > 0) }).toEqual({ head: {}, red: [true, true, true] });
}, 900_000);
