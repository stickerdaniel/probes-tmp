import { expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import promises from "node:fs/promises";
import path from "node:path";
import { Clock, Effect, Exit, Cause, Fiber, Layer, Option } from "effect";
import { accountsOf } from "../test/admission-seams.ts";
import { noEdit } from "../test/grants.ts";
import { scratch } from "../test/harness.ts";
import { moving } from "../test/tailscale-route/issuer.ts";
import * as base from "./review-gp-base-profiles.ts";
import * as c1 from "./review-gp-c1-profiles.ts";
import * as fixed from "./review-gp-fixed-profiles.ts";
import * as head from "./profiles.ts";

const modules: Record<string, any> = { base, c1, fixed, head };
const work = head.stdio("work");
const def = head.stdio("default");
const desk = { entry: "desktop" } as const;
const D = { id: "default", desktopControl: true };
const stores: Record<string, object> = {
  closed: { profiles: [D, { id: "work", desktopControl: true, disconnected: true }], grants: [head.freshGrant(def), head.freshGrant(work), head.freshGrant(desk)], chosen: { p: "work" }, connected: { p: [] } },
  fresh: { profiles: [D], grants: [head.freshGrant(def), head.freshGrant(desk)] },
  open: { profiles: [D, { id: "work", desktopControl: true }], grants: [head.freshGrant(def), head.freshGrant(work), head.freshGrant(desk)], chosen: { q: "work" }, connected: { q: ["work"] } },
};
const ops = ["none", "used", "usedWork", "desk", "narrow", "group", "disconnect"] as const;
const places = ["work", "1", "2", "3"] as const;
const results = ["connected", "not", "fail"] as const;
const inventory = Effect.succeed({ resources: [], tools: [], unseen: [], absent: [], uninstalled: [] });
const root = scratch("review-gp-gone");
let serial = 0;
let crashes = 0;
const ticks = async () => { for (let i = 0; i < 4; i++) await new Promise((done) => setImmediate(done)); };

type Case = { name: string; store: string; result: string; op: string; place: string; stop: string; bits: number };

const run = async (c: Case) => {
  const module = modules[c.name];
  const file = path.join(root, `${serial++}.json`);
  fs.writeFileSync(file, JSON.stringify(stores[c.store]));
  const time = moving();
  const problems: string[] = [];
  const pairs = new Map<string, string>();
  const pair = (who: string, generation: number | undefined, grant: any, where: string) => {
    if (generation === undefined) return;
    const revision = head.revisionOf(grant);
    const known = pairs.get(`${who}@${generation}`);
    if (known !== undefined && known !== revision) problems.push(`number ${who}@${generation} has two grants, ${where}`);
    pairs.set(`${who}@${generation}`, revision);
  };
  const versions: boolean[] = [];
  const snapshots: Array<{ readonly text: string; readonly at: number; told?: Map<string, string> }> = [];
  let live: any;
  const observe = (where: string) => { if (live !== undefined) Effect.runSync(current(live, where)); for (const each of snapshots) each.told ??= new Map(pairs); };
  const isOpenIn = () => { const s = JSON.parse(fs.readFileSync(file, "utf8")); return s.profiles.some((p: any) => p.id === "work" && p.disconnected !== true); };
  const readFile = (where: string) => {
    const s = JSON.parse(fs.readFileSync(file, "utf8"));
    versions.push(isOpenIn());
    if (s.grantCounter === undefined) return;
    for (const [who, generation] of Object.entries(s.grantGenerations) as [string, number][]) {
      if (generation > s.grantCounter) problems.push(`number above the counter ${where}`);
      const id = who.startsWith("stdio:") ? who.slice(6) : undefined;
      const principal = id === undefined ? desk : head.stdio(id);
      const shut = id !== undefined && s.profiles.find((p: any) => p.id === id)?.disconnected === true;
      void shut; void principal;
    }
  };
  const current = (profiles: any, where: string) => Effect.gen(function* () {
    for (const [who, principal] of [["stdio:work", work], ["stdio:default", def], ["desktop", desk]] as const) {
      const { grant, generation } = yield* profiles.current(principal);
      pair(who, generation, grant, where);
    }
    return !head.opensNothing((yield* profiles.grant(work)) as any);
  }) as Effect.Effect<boolean>;
  const at = <A>(use: (profiles: any) => Effect.Effect<A, any, any>) =>
    Effect.runPromise(Effect.flatMap(module.Profiles, use).pipe(Effect.provide(module.layerProfiles(file).pipe(Layer.provide(accountsOf([])))), Effect.provideService(Clock.Clock, time.clock)) as Effect.Effect<A>);
  const level = (profiles: any, principal: any) => Effect.ignore(Effect.flatMap(profiles.access(principal) as Effect.Effect<any, any>, ({ grant, revision }) => profiles.save({ grant: { ...grant, selection: { kind: "allAccounts", defaultLevel: "read" } }, expectedRevision: revision, edit: noEdit }, inventory) as Effect.Effect<any, any>));
  const opOf = (profiles: any): Effect.Effect<any> => {
    switch (c.op) {
      case "used": return profiles.used("default", Option.none());
      case "usedWork": return profiles.used("work", Option.some("x"));
      case "desk": return level(profiles, desk);
      case "narrow": return level(profiles, work);
      case "group": return Effect.ignore(profiles.setGroup("work", false) as Effect.Effect<any, any>);
      case "disconnect": return Effect.exit(profiles.disconnect({ program: "p", entries: {}, withOthers: true }, Effect.void) as Effect.Effect<any, any>);
      default: return Effect.void;
    }
  };
  const opNow = Promise.withResolvers<void>();
  const stopNow = Promise.withResolvers<void>();
  const original = promises.rename;
  let count = 0;
  const spy = spyOn(promises, "rename").mockImplementation(async (from: any, to: any) => {
    if (to !== file) return original(from, to);
    count += 1;
    const mine = count;
    observe(`before save ${mine}`);
    if (c.op !== "none" && c.place === String(mine)) { opNow.resolve(); await ticks(); }
    if (c.stop === String(mine)) { stopNow.resolve(); await ticks(); }
    if (((c.bits >> Math.min(mine - 1, 3)) & 1) === 0) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
    await original(from, to);
    readFile(`file after save ${mine}`);
    snapshots.push({ text: fs.readFileSync(file, "utf8"), at: mine });
  });
  let answer = "";
  let didDisconnect = false;
  let memory = false;
  try {
    memory = await at((profiles) => Effect.gen(function* () {
      live = profiles;
      yield* current(profiles, "at the start");
      const op = c.op === "none" ? undefined : yield* Effect.forkChild(Effect.andThen(Effect.promise(() => opNow.promise), opOf(profiles)), { startImmediately: true });
      const trial = yield* profiles.trying("work", "p");
      const connecting: any = yield* Effect.forkChild(trial((ready: any) => Effect.gen(function* () {
        yield* ready;
        yield* current(profiles, "during the trial");
        if (c.op !== "none" && c.place === "work") { opNow.resolve(); yield* Fiber.await(op as any); yield* current(profiles, "during the trial after the other"); }
        if (c.stop === "work") { stopNow.resolve(); return yield* Effect.never; }
        if (c.result === "fail") return yield* Effect.fail({ _tag: "Broken" });
        return c.result === "connected";
      }) as any, (ok: boolean) => ok) as Effect.Effect<boolean, any>, { startImmediately: true });
      const stopping = c.stop === "none" ? undefined : yield* Effect.forkChild(Effect.andThen(Effect.promise(() => stopNow.promise), Fiber.interrupt(connecting)), { startImmediately: true });
      const exit: any = yield* Fiber.await(connecting);
      answer = Exit.isSuccess(exit) ? (exit.value ? "connected" : "not") : Cause.hasInterruptsOnly(exit.cause) ? "gone" : "failed";
      yield* current(profiles, "after the answer");
      opNow.resolve(); stopNow.resolve();
      if (stopping) yield* Fiber.await(stopping);
      if (op) { const e: any = yield* Fiber.await(op); didDisconnect = c.op === "disconnect" && Exit.isSuccess(e) && Exit.isSuccess(e.value); }
      return yield* current(profiles, "at the end");
    }));
  } finally { spy.mockRestore(); }
  observe("at the very end");
  live = undefined;
  const onDisk = isOpenIn();
  time.later(60_000);
  const restarted = await at((profiles) => Effect.gen(function* () {
    const open = yield* current(profiles, "after the restart");
    yield* level(profiles, desk);
    yield* current(profiles, "after a later change of the desktop");
    yield* level(profiles, work);
    yield* current(profiles, "after a later change of work");
    return open;
  }));
  if (restarted !== onDisk) problems.push(`the start reads ${restarted}, the file says ${onDisk}`);
  if (c.store !== "open") {
    const shut = answer === "not" || answer === "failed";
    if (shut && memory) problems.push("open in memory after a failed connect");
    if (shut && restarted) problems.push("open after the restart after a failed connect");
    if (shut && versions.includes(true)) problems.push("one version of the file was open in a failed connect");
    if (answer === "connected" && !didDisconnect && !memory) problems.push("closed in memory after a good connect");
    if (answer === "connected" && !didDisconnect && !restarted) problems.push("closed after the restart after a good connect");
    if (answer === "gone" && !didDisconnect && memory !== restarted) problems.push(`caller gone: memory ${memory}, after the restart ${restarted}`);
    if (answer === "gone" && !didDisconnect && c.stop === "1" && memory) problems.push("caller gone in the first save: open in memory");
    if (answer === "gone" && !didDisconnect && c.stop === "1" && restarted) problems.push("caller gone in the first save: open after the restart");
    if (answer === "gone" && !didDisconnect && memory && !restarted && c.stop !== "1") problems.push(`caller gone at ${c.stop}: memory true, after the restart false`);
    if (didDisconnect && memory) problems.push("open in memory after a disconnect");
    if (didDisconnect && restarted) problems.push("open after the restart after a disconnect");
  }
  for (const { text, at: save, told } of snapshots) {
    fs.writeFileSync(file, text);
    crashes += 1;
    await at((profiles) => Effect.gen(function* () {
      const seen = (step: string) => Effect.gen(function* () {
        for (const [who, principal] of [["stdio:work", work], ["stdio:default", def], ["desktop", desk]] as const) {
          const { grant, generation } = yield* profiles.current(principal);
          const known = told?.get(`${who}@${generation}`);
          if (generation !== undefined && known !== undefined && known !== head.revisionOf(grant)) problems.push(`crash after a save: number ${who}@${generation} told before means another grant ${step}`);
        }
      }) as Effect.Effect<void>;
      yield* seen("at the start");
      yield* level(profiles, desk);
      yield* seen("after a change of the desktop");
      yield* Effect.exit(profiles.open("work", "q") as Effect.Effect<any, any>);
      yield* seen("after work opens");
      yield* level(profiles, work);
      yield* seen("after a change of work");
    }));
    void save;
  }
  fs.rmSync(file, { force: true });
  return { problems, answer, count };
};

const casesOf = (name: string): Case[] => Object.keys(stores).flatMap((store) => results.flatMap((result) => ops.flatMap((op) => (op === "none" ? ["work"] : places).flatMap((place) => ["none", ...places].flatMap((stop) => Array.from({ length: 16 }, (_, bits) => ({ name, store, result, op, place, stop, bits })))))));

test.each(["c1", "fixed"])("REVIEW GONE %s", async (name) => {
  const seen = new Map<string, { count: number; first: string }>();
  const answers: Record<string, number> = {};
  const cases = casesOf(name);
  for (const each of cases) {
    let out: { problems: string[]; answer: string };
    try { out = await run(each); } catch (error) { out = { problems: [`threw ${String(error).slice(0, 200)}`], answer: "threw" }; }
    answers[out.answer] = (answers[out.answer] ?? 0) + 1;
    for (const problem of new Set(out.problems)) {
      const key = problem.replace(/@\d+/, "@N");
      const held = seen.get(key);
      seen.set(key, { count: (held?.count ?? 0) + 1, first: held?.first ?? JSON.stringify(each) });
    }
  }
  console.log(`GONE ${name} crashes ${crashes} cases ${cases.length} answers ${JSON.stringify(answers)} problems ${JSON.stringify([...seen], null, 1)}`);
  expect(cases.length).toBeGreaterThan(1000);
}, 1_500_000);
