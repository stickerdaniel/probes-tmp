import { expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import promises from "node:fs/promises";
import path from "node:path";
import { Clock, Effect, Layer, Option } from "effect";
import { accountsOf } from "../test/admission-seams.ts";
import { noEdit } from "../test/grants.ts";
import { scratch } from "../test/harness.ts";
import { moving } from "../test/tailscale-route/issuer.ts";
import * as older from "./review-gp-older-profiles.ts";
import * as base from "./review-gp-base-profiles.ts";
import * as c1 from "./review-gp-c1-profiles.ts";
import * as head from "./profiles.ts";

const modules: Record<string, any> = { older, base, c1, head };
const desk = { entry: "desktop" } as const;
const ids = ["default", "work", "other"];
const inventory = Effect.succeed({ resources: [], tools: [], unseen: [], absent: [], uninstalled: [] });
const root = scratch("review-gp-numbers");
const legacy = (profile: string) => ({ principal: head.stdio(profile), selection: { kind: "allAccounts", defaultLevel: "read" }, tools: { kind: "all" }, entries: [] });
const D = { id: "default", desktopControl: true };
const seeds: ReadonlyArray<readonly [string, string | undefined]> = [
  ["no file", undefined],
  ["unread", "{ not json"],
  ["lost", JSON.stringify({ profiles: [D], grants: [head.closedGrant(head.stdio("default"))], lost: true })],
  ["no grants", JSON.stringify({ profiles: [D, { id: "work", desktopControl: true }] })],
  ["no default", JSON.stringify({ profiles: [{ id: "work", desktopControl: true }], grants: [head.freshGrant(head.stdio("work")), head.freshGrant(desk)] })],
  ["legacy", JSON.stringify({ profiles: [D, { id: "work", desktopControl: true, disconnected: true }], grants: [legacy("default"), legacy("work")] })],
  ["stray and double", JSON.stringify({ profiles: [D], grants: [head.freshGrant(head.stdio("default")), head.closedGrant(head.stdio("default")), head.freshGrant(head.stdio("gone"))] })],
];
const random = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const missingIn = (text: string) => {
  const s = JSON.parse(text);
  if (s.grantCounter === undefined) return s.grantGenerations === undefined ? undefined : "numbers without a counter";
  const wanted = [...s.profiles.map((p: any) => `stdio:${p.id}`), ...(s.grants.some((g: any) => g.principal.entry === "desktop") ? ["desktop"] : [])].sort();
  const had = Object.keys(s.grantGenerations ?? {}).sort();
  if (!wanted.includes("stdio:default")) return "no default profile";
  if (JSON.stringify(wanted) !== JSON.stringify(had)) return `wanted ${wanted} had ${had}`;
  if (Object.values(s.grantGenerations).some((n: any) => n > s.grantCounter)) return "a number above the counter";
  return undefined;
};

test("REVIEW NUMBERS every written file is complete, and main and head read the same numbers from it", async () => {
  const problems = new Map<string, string>();
  const problem = (what: string, where: string) => { if (!problems.has(what)) problems.set(what, where); };
  let files = 0, numberedFiles = 0, compared = 0, older = 0;
  const at = <A>(name: string, file: string, time: ReturnType<typeof moving>, use: (profiles: any) => Effect.Effect<A, any, any>) =>
    Effect.runPromise(Effect.flatMap(modules[name].Profiles, use).pipe(Effect.provide(modules[name].layerProfiles(file).pipe(Layer.provide(accountsOf([])))), Effect.provideService(Clock.Clock, time.clock)) as Effect.Effect<A>);
  const numbers = (profiles: any) => Effect.forEach([desk, ...ids.map(head.stdio)], (p) => Effect.map(profiles.current(p) as Effect.Effect<any>, ({ grant, generation }) => [generation, head.revisionOf(grant)]));
  const original = promises.rename;
  for (let round = 0; round < 210; round++) {
    const next = random(round + 1);
    const pick = <A,>(from: ReadonlyArray<A>) => from[Math.floor(next() * from.length)] as A;
    const [kind, contents] = seeds[round % seeds.length] as (typeof seeds)[number];
    const file = path.join(root, `r${round}.json`);
    if (contents !== undefined) fs.writeFileSync(file, contents);
    const time = moving();
    const versions: Array<{ readonly text: string; readonly by: string }> = [];
    let writer = "";
    const spy = spyOn(promises, "rename").mockImplementation(async (from: any, to: any) => {
      if (to !== file) return original(from, to);
      if (next() < 0.25) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
      await original(from, to);
      versions.push({ text: fs.readFileSync(file, "utf8"), by: writer });
    });
    try {
      for (let start = 0; start < 5; start++) {
        writer = pick(["head", "head", "base", "c1", "older"]);
        await at(writer, file, time, (profiles) => Effect.gen(function* () {
          for (let step = 0; step < 8; step++) {
            const id = pick(ids);
            const program = pick(["p", "q"]);
            const principal = next() < 0.3 ? desk : head.stdio(id);
            const save = Effect.flatMap(profiles.access(principal) as Effect.Effect<any, any>, ({ grant, revision }) => profiles.save({ grant: { ...grant, selection: { kind: "allAccounts", defaultLevel: pick(["none", "read", "readWrite"]) } }, expectedRevision: revision, edit: noEdit }, inventory) as Effect.Effect<any, any>);
            const good = next() < 0.5;
            const steps: Array<Effect.Effect<any, any>> = [
              save, save, profiles.open(id, program), profiles.used(id, Option.none()), profiles.setGroup(id, next() < 0.5),
              profiles.disconnect({ program, entries: {}, withOthers: true }, Effect.void),
              Effect.flatMap(profiles.trying(id, program) as Effect.Effect<any>, (trial) => trial((ready: any) => Effect.andThen(ready, profiles.used("default", Option.none())), () => good)),
            ];
            yield* Effect.exit(pick(steps));
          }
        }));
        time.later(1000);
      }
    } finally { spy.mockRestore(); }
    for (const [index, { text, by }] of versions.entries()) {
      files += 1;
      if (text.includes("grantCounter")) numberedFiles += 1;
      if (by === "older") { older += 1; if (text.includes("grantCounter") || text.includes("grantGenerations")) problem("the older version keeps the numbers", `${kind} ${round}`); }
      const missing = missingIn(text);
      if (missing !== undefined) problem(`${by}: ${missing}`, `${kind} ${round}`);
      if (index % 5 !== 0) continue;
      compared += 1;
      const seen = [];
      for (const name of ["base", "head"]) {
        const copy = path.join(root, `copy-${name}.json`);
        fs.writeFileSync(copy, text);
        seen.push(JSON.stringify(await at(name, copy, time, numbers)));
      }
      if (seen[0] !== seen[1]) problem("main and head read other numbers", `${kind} ${round} ${seen}`);
    }
  }
  const control = JSON.parse(JSON.stringify({ profiles: [D], grants: [head.freshGrant(head.stdio("default"))], grantCounter: 5, grantGenerations: {} }));
  const seenControl = [];
  for (const name of ["base", "head"]) { const copy = path.join(root, `control-${name}.json`); fs.writeFileSync(copy, JSON.stringify(control)); seenControl.push(JSON.stringify(await at(name, copy, moving(), (profiles) => profiles.current(head.stdio("default"))))); }
  console.log(`NUMBERS ${JSON.stringify({ files, numberedFiles, older, compared, controlDiffers: seenControl[0] !== seenControl[1], controlFlagged: missingIn(JSON.stringify(control)), problems: [...problems] }, null, 1)}`);
  expect({ problems: [...problems], controlDiffers: seenControl[0] !== seenControl[1] }).toEqual({ problems: [], controlDiffers: true });
}, 1_200_000);
