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

test("REVIEW GATE MODEL", async () => {
  const head = await modelled(gate, 600);
  console.log(`GATE head ${JSON.stringify(head)}`);
  const controls = { lostwake: await modelled(lostwake as typeof gate, 30), early: await modelled(early as typeof gate, 30) };
  console.log(`GATE controls ${JSON.stringify(controls)}`);
  expect({ head: head.problems, lostwake: Object.keys(controls.lostwake.problems).length > 0, early: Object.keys(controls.early.problems).length > 0 }).toEqual({ head: {}, lostwake: true, early: true });
}, 900_000);

test("REVIEW GATE ENGINE a region of a caller sees one whole grant, no save of its own inside, and other saves pass", async () => {
  const problems = new Map<string, number>();
  const problem = (what: string) => void problems.set(what, (problems.get(what) ?? 0) + 1);
  const file = path.join(scratch("review-gp-gate"), "profiles.json");
  const stated = (principal: any, n: number) => ({ ...freshGrant(principal), newTools: "off" as const, known: [`k${n}`], selection: { kind: "allAccounts" as const, defaultLevel: n % 2 === 0 ? ("read" as const) : ("readWrite" as const) } });
  const who = [{ caller: desktop, principal: { entry: "desktop" } as const }, { caller: actingAs("default"), principal: stdio("default") }, { caller: actingAs("desktop"), principal: stdio("desktop") }, { caller: actingAs(twin), principal: stdio(twin) }];
  fs.writeFileSync(file, JSON.stringify({ profiles: ["default", "desktop", twin].map((id) => ({ id, desktopControl: true })), grants: who.map(({ principal }) => stated(principal, 0)) }));
  const next = random(99);
  const original = promises.rename;
  const spy = spyOn(promises, "rename").mockImplementation(async (from: any, to: any) => {
    if (to === file && next() < 0.2) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
    return original(from, to);
  });
  const tally = { regions: 0, saves: 0, failed: 0, othersInside: 0, owner: 0 };
  const last = who.map(({ principal }) => revisionOf(stated(principal, 0)));
  const savesBy = who.map(() => 0);
  const time = moving();
  const at = <A, E>(use: Effect.Effect<A, E, any>) => Effect.runPromise(use.pipe(Effect.provide(Layer.mergeAll(layerProfiles(file).pipe(Layer.provide(accountsOf([]))), accountsOf([]), Layer.succeed(PlatformTools)({ current: Effect.succeed([]) }))), Effect.provideService(Clock.Clock, time.clock)) as Effect.Effect<A, E>);
  const wholeOf = (grant: any) => { const n = Number(grant.known[0]?.slice(1)); return grant.known.length === 1 && grant.selection.defaultLevel === (n % 2 === 0 ? "read" : "readWrite"); };
  try {
    await at(Effect.gen(function* () {
      const profiles = yield* Profiles;
      let serial = 0;
      const saver = (index: number) => Effect.gen(function* () {
        const { principal } = who[index]!;
        for (let i = 0; i < 60; i++) {
          const grant = stated(principal, ++serial);
          const { revision } = yield* profiles.access(principal);
          const tools = [...new Set([...(yield* profiles.grant(principal)).known, ...grant.known])].map((name) => ({ name, effect: "read" as const, integration: "" }));
          const exit = yield* Effect.exit(profiles.save({ grant, expectedRevision: revision, edit: noEdit }, Effect.as(Effect.yieldNow, { resources: [], tools, unseen: [], absent: [], uninstalled: [] })));
          if (Exit.isSuccess(exit)) { tally.saves += 1; savesBy[index]! += 1; last[index] = exit.value.revision; if (exit.value.revision !== revisionOf(grant)) problem("another grant was saved"); } else tally.failed += 1;
          if (i % 5 === 0) yield* Effect.sleep(1);
        }
      });
      const caller = (index: number, turns: number) => Effect.gen(function* () {
        const { caller, principal } = who[index]!;
        const fenced = yield* fencedFor(caller);
        for (let i = 0; i < 120; i++) {
          yield* Effect.exit(fenced((current: any) => Effect.gen(function* () {
            tally.regions += 1;
            if (!wholeOf(current.grant)) problem("half a grant");
            const before = [...savesBy];
            for (let t = 0; t < turns; t++) yield* Effect.yieldNow;
            if (i % 10 === 0) yield* Effect.sleep(3);
            const now = yield* profiles.grant(principal);
            if (revisionOf(now) !== revisionOf(current.grant)) problem(`the grant changed inside the region of ${JSON.stringify(principal)}`);
            if (savesBy.some((count, other) => other !== index && count !== before[other])) tally.othersInside += 1;
          })));
          yield* Effect.yieldNow;
        }
      });
      const owning = Effect.gen(function* () {
        const fenced = yield* fencedFor(owner);
        for (let i = 0; i < 100; i++) yield* fenced((current: any) => Effect.sync(() => { tally.owner += 1; if ("grant" in current) problem("the owner has a grant"); }));
      });
      const all = yield* Effect.timeoutOption(Effect.all([...who.flatMap((_, index) => [saver(index), caller(index, 1), caller(index, 4), caller(index, 0)]), owning], { concurrency: "unbounded" }), 120_000);
      if (all._tag === "None") problem("the work does not end");
      for (const [index, { principal }] of who.entries()) if (revisionOf(yield* profiles.grant(principal)) !== last[index]) problem("the memory holds another grant than the last good save");
    }) as Effect.Effect<void, any, any>);
  } finally { spy.mockRestore(); }
  const restarted = await at(Effect.flatMap(Profiles, (profiles) => Effect.forEach(who, ({ principal }) => Effect.map(profiles.grant(principal), revisionOf))));
  if (JSON.stringify(restarted) !== JSON.stringify(last)) problem("the file holds another grant than the last good save");
  console.log(`GATE ENGINE ${JSON.stringify({ tally, problems: Object.fromEntries(problems) })}`);
  expect({ problems: Object.fromEntries(problems), saved: tally.saves > 50, passed: tally.othersInside > 0 }).toEqual({ problems: {}, saved: true, passed: true });
}, 300_000);
