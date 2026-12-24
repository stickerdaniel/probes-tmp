import type { Generation } from "@ownmcp/browser/supervisor";
import { Effect, Scope } from "effect";
import { makeWatch } from "../live-reads.ts";
import { startSite } from "./servers.ts";
import { type Fault, type Opened, readTab, signInWindow } from "./tabs.ts";

const rounds = 3;
const unseen = "a page of the site closed before the program saw it";

const watched = (loud: boolean) => {
  const watch = makeWatch(() => undefined);
  const sent = new Map<string, number>();
  const stops = new Set<string>();
  const fault: Fault = {
    call: (chrome) => {
      const reason = watch.stopped();
      if (reason !== undefined) stops.add(reason);
      if (reason === unseen) watch.reset();
      const counted: Generation["call"] = (method, params, sessionId, within) => {
        sent.set(method, (sent.get(method) ?? 0) + 1);
        const passed = chrome.call(method, params, sessionId, within);
        const own = method === "Page.createIsolatedWorld" && params !== undefined && Reflect.get(params, "worldName") === "ownmcp-live";
        return loud && own ? Effect.andThen(chrome.call("Runtime.enable", {}, sessionId), passed) : passed;
      };
      return Effect.runSync(Scope.provide(watch.instrument("a", { ...chrome, call: counted }), Scope.makeUnsafe())).call;
    },
  };
  return { watch, sent, stops, fault };
};

const site = startSite();
const tab = (): Opened => ({ layer: "L2", origin: site.origin, open: site.open, arguments: [] });
const readers = { "reading tab": (fault?: Fault) => readTab("signed in", tab(), fault), "sign-in window": (fault?: Fault) => signInWindow(tab(), fault) };
const valuesOf = (report: unknown) => new Map(Object.entries(report as Record<string, unknown>).map(([name, value]) => [name, JSON.stringify(value)]));
let bad = 0;

for (const [name, read] of Object.entries(readers)) {
  const [quiet, loud] = [watched(false), watched(true)];
  const without: Array<Map<string, string>> = [];
  const withWatch: Array<Map<string, string>> = [];
  for (let round = 0; round < rounds; round += 1) {
    without.push(valuesOf((await read()).report));
    withWatch.push(valuesOf((await read(quiet.fault)).report));
  }
  const control = valuesOf((await read(loud.fault)).report);
  const names = new Set([...without, ...withWatch].flatMap((report) => [...report.keys()]));
  const seen = (reports: ReadonlyArray<Map<string, string>>, signal: string) => new Set(reports.map((report) => report.get(signal) ?? "missing"));
  const unsteady = [...names].filter((signal) => seen(without, signal).size > 1);
  const differs = [...names].filter((signal) => !unsteady.includes(signal) && [...seen(withWatch, signal)].some((value) => !seen(without, signal).has(value)));
  const heard = [...names].filter((signal) => !unsteady.includes(signal) && !seen(without, signal).has(control.get(signal) ?? "missing"));
  for (const signal of [...unsteady, ...differs]) console.log(`VALUE ${name} | ${signal} | without ${[...seen(without, signal)].join(" / ").slice(0, 160)} | with ${[...seen(withWatch, signal)].join(" / ").slice(0, 160)}`);
  const looks = quiet.sent.get("Page.createIsolatedWorld") ?? 0;
  console.log(`PROOF compare ${process.platform} ${process.arch} ${name}: ${names.size} values, ${rounds} rounds each, differ ${JSON.stringify(differs)}, unsteady without the watch ${JSON.stringify(unsteady)}, Log.enable ${quiet.sent.get("Log.enable") ?? 0}, worlds ${looks}, stops ${JSON.stringify([...quiet.stops, quiet.watch.stopped() ?? "none"])}, a loud watch differs in ${JSON.stringify(heard)}`);
  if (differs.length > 0 || heard.length === 0 || looks === 0) bad += 1;
}
await site.stop();
process.exit(bad);
