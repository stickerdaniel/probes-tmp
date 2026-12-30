import { expect, test } from "bun:test";
import { Effect } from "effect";
import { flush, latest, pass, ready, site, type World, withWorld } from "./stand-in.ts";

const other = "https://other.test";
const from = Number(process.env["SEED"] ?? 1);
const count = Number(process.env["COUNT"] ?? 150);

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const run = (seed: number) => {
  const next = random(seed);
  const pick = <A>(all: ReadonlyArray<A>) => all[Math.floor(next() * all.length)] as A;
  const log: string[] = [];
  return withWorld(
    (made: World) =>
      Effect.gen(function* () {
        let desktop = yield* ready(made);
        const elsewhere = made.addTab("https://third.test/");
        const touched = new Set<number>([elsewhere]);
        const asked = new Map<number, ReturnType<typeof latest>>();
        const documents: string[] = [];
        let id = 0;
        const check = (when: string) => {
          for (const tab of touched) if (!made.pages.has(tab)) throw new Error(`seed ${seed}: the person's tab ${tab} is gone after ${when}\n${log.join("\n")}`);
        };
        made.world.answer = () => (next() < 0.2 ? undefined : { kind: "reply", status: 200, headers: {}, body: "" });
        made.world.onCreated = (tab) => (next() < 0.15 ? undefined : next() < 0.1 ? made.load(tab, "https://third.test/login") : made.load(tab));
        for (let step = 0; step < 40; step += 1) {
          const own = [...made.pages.keys()].filter((tab) => !touched.has(tab));
          const what = pick(["request", "request", "request", "named", "activate", "discard", "away", "refuse", "allow", "allow", "restart", "revoke", "grant", "grant", "pass", "pass", "pass", "pass"]);
          if (what === "request" || what === "named") {
            id += 1;
            const origin = pick([site, other]);
            const document = what === "named" ? pick(documents.length === 0 ? [""] : documents) : "";
            log.push(`${step} request ${id} ${origin} ${document}`);
            desktop.request(id, { origin, url: `/r${id}`, ...(document === "" ? {} : { document }) });
            asked.set(id, desktop);
          } else if (what === "activate") {
            const tab = pick([...made.pages.keys()]);
            log.push(`${step} activate ${tab}`);
            touched.add(tab);
            made.activate(tab);
            const page = made.pages.get(tab);
            if (page !== undefined) made.pages.set(tab, { ...page, lastAccessed: 1_000_000 + step });
          } else if (what === "discard" && own.length > 0) {
            const tab = pick(own);
            log.push(`${step} discard ${tab} -> ${made.discard(tab)}`);
          } else if (what === "away" && own.length > 0) {
            const tab = pick(own);
            log.push(`${step} away ${tab}`);
            made.navigate(tab, "https://third.test/login");
          } else if (what === "refuse") {
            log.push(`${step} refuse`);
            made.world.onRemove = () => { throw new Error("Tabs cannot be edited right now"); };
          } else if (what === "allow") {
            log.push(`${step} allow`);
            made.world.onRemove = () => undefined;
          } else if (what === "restart") {
            log.push(`${step} restart`);
            asked.clear();
            documents.length = 0;
            yield* made.restartWorker();
            desktop = yield* ready(made);
          } else if (what === "revoke") {
            log.push(`${step} revoke`);
            made.revoke(site);
          } else if (what === "grant") {
            log.push(`${step} grant`);
            made.grant(site);
          } else {
            const time = pick(["100 millis", "1 second", "10 seconds", "1 minute", "5 minutes"] as const);
            log.push(`${step} pass ${time}`);
            yield* pass(time);
          }
          if (next() < 0.7) yield* flush;
          check(log.at(-1) ?? "");
          for (const [one, on] of asked) { const document = (on.outcome(one) as any)?.document; if (document !== undefined && !documents.includes(document)) documents.push(document); }
        }
        made.world.onRemove = () => undefined;
        for (let turn = 0; turn < 3; turn += 1) yield* pass("6 minutes");
        check("the end");
        const left = [...made.pages.keys()].filter((tab) => !touched.has(tab));
        const open = [...asked].filter(([one, on]) => on.outcome(one) === undefined).map(([one]) => one);
        const sent = made.documents.flatMap((document) => document.asked).filter(({ send }) => send).map(({ url }) => url);
        const twice = sent.filter((url, place) => sent.indexOf(url) !== place);
        if (left.length > 0 || open.length > 0 || twice.length > 0 || made.kept().length > 0) throw new Error(`seed ${seed}: left ${left}, unanswered ${open}, twice ${twice}, marks ${made.kept()}\n${log.join("\n")}`);
      }),
    (made) => { made.patterns.add(`${site}/*`); made.patterns.add(`${other}/*`); },
  );
};

test("fuzz", async () => {
  const failures: string[] = [];
  for (let seed = from; seed < from + count; seed += 1) await run(seed).catch((error) => failures.push(String(error).slice(0, 2500)));
  console.log(`seeds ${from} to ${from + count - 1}: ${failures.length} failures`);
  for (const failure of failures.slice(0, 3)) console.log(failure);
  expect(failures.length).toBe(0);
}, 600_000);
