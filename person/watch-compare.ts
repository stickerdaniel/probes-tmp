import { readFileSync, writeFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import path from "node:path";
import type { Generation } from "@ownmcp/browser/supervisor";
import { Effect, Scope } from "effect";
import { makeWatch } from "../live-reads.ts";
import { reported, startSite } from "./servers.ts";
import { type Fault, type Opened, readTab, signInWindow } from "./tabs.ts";

const rounds = Number(process.env["ROUNDS"] ?? 8);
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

const script = path.join(import.meta.dir, "pages", "page.js");
const before = readFileSync(script, "utf8");
const EARLY = "const early = { visibility: document.visibilityState, focus: document.hasFocus(), \"inner size\": [innerWidth, innerHeight], \"outer size\": [outerWidth, outerHeight], place: [screenX, screenY], ready: document.readyState, \"history state\": history.state, \"scroll restoration\": history.scrollRestoration, prerendering: document.prerendering, discarded: document.wasDiscarded, isolated: crossOriginIsolated, \"agent cluster\": window.originAgentCluster, bars: [locationbar.visible, menubar.visible, toolbar.visible, personalbar.visible, statusbar.visible, scrollbars.visible], active: navigator.userActivation.isActive };\nconst earlyEvents = [];\nfor (const type of [\"resize\", \"focus\", \"blur\", \"pageshow\", \"pagehide\", \"popstate\", \"hashchange\"]) addEventListener(type, () => earlyEvents.push(type), true);\nfor (const type of [\"visibilitychange\", \"freeze\", \"resume\", \"prerenderingchange\"]) document.addEventListener(type, () => earlyEvents.push(type), true);\nconst opening = () => { const [nav] = performance.getEntriesByType(\"navigation\"); const own = nav.toJSON(); const plain = (value) => (typeof value === \"number\" ? (value === 0 ? 0 : \"more than 0\") : value);\n  return { ...Object.fromEntries(Object.entries(early).map(([name, value]) => [`early ${name}`, value])), \"early events\": earlyEvents.join(\",\"), \"visibility entries\": performance.getEntriesByType(\"visibility-state\").map(({ name, startTime }) => [name, startTime === 0]), ...Object.fromEntries(Object.entries(own).filter(([name]) => ![\"name\"].includes(name)).map(([name, value]) => [`nav ${name}`, [\"responseStatus\", \"redirectCount\", \"transferSize\", \"encodedBodySize\"].includes(name) ? value : name === \"confidence\" ? String(value && value.value) : plain(value)])), \"nav confidence\": nav.confidence?.value ?? \"none\", \"nav entropy\": nav.systemEntropy ?? \"none\", \"paint names\": performance.getEntriesByType(\"paint\").map(({ name }) => name), \"heap limit\": performance.memory?.jsHeapSizeLimit, \"heap total\": performance.memory?.totalJSHeapSize, \"timing order\": performance.timing.domainLookupStart - performance.timing.fetchStart < 50, \"nav entry index\": globalThis.navigation?.currentEntry?.index, \"window keys\": Object.getOwnPropertyNames(window).length, \"resource names\": performance.getEntriesByType(\"resource\").map(({ name }) => name.replace(location.origin, \"\")).slice(0, 6), \"size changed since start\": JSON.stringify([innerWidth, innerHeight]) !== JSON.stringify(early[\"inner size\"]), \"place later\": [screenX, screenY] };\n};\n";
const asked = `    "history length": history.length,\n`;
if (before.split(asked).length !== 2) throw new Error("page.js has changed");
writeFileSync(script, EARLY + before.replace(asked, `${asked}    ...opening(),\n`).replace(asked, `${asked}    referrer: document.referrer,\n    "navigation type": performance.getEntriesByType("navigation").map(({ type }) => type),\n    "navigation entries": globalThis.navigation?.entries().length,\n    "can go back": globalThis.navigation?.canGoBack,\n    "came from": String(globalThis.navigation?.activation?.from),\n    "came from address": globalThis.navigation?.activation?.from?.url ?? "none",\n    "activation type": globalThis.navigation?.activation?.navigationType ?? "none",\n    "entry state": JSON.stringify([history.state, globalThis.navigation?.currentEntry?.getState() ?? null]),\n    "ancestor origins": [...location.ancestorOrigins],\n    "base address": document.baseURI === location.href,\n    "has an opener": window.opener !== null,\n    "window name": window.name,\n    "a person acted": navigator.userActivation.hasBeenActive,\n`));

const site = startSite();
const inner = Number(new URL(site.origin).port);
const heads: Array<string> = [];
const front = createServer((client) => {
  const server = connect(inner, "127.0.0.1");
  client.on("data", (chunk) => {
    const text = chunk.toString("latin1");
    if (text.startsWith("GET / HTTP/1.1\r\n")) heads.push(text.split("\r\n\r\n")[0] ?? "");
    setTimeout(() => server.writable && server.write(chunk), Number(process.env["LATENCY"] ?? 100));
  });
  server.on("data", (chunk) => void client.write(chunk));
  client.on("close", () => server.destroy()).on("error", () => server.destroy());
  server.on("close", () => client.destroy()).on("error", () => client.destroy());
});
const port = await new Promise<number>((resolve) => front.listen(0, "127.0.0.1", () => { const at = front.address(); resolve(typeof at === "object" && at !== null ? at.port : 0); }));
const origin = `http://localhost:${port}`;
const open: Opened["open"] = () => {
  heads.length = 0;
  return site.open();
};
const tab = (): Opened => ({ layer: "L2", origin, open, arguments: [] });
const opening = ["history length", "first request", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-user", "sec-fetch-dest", "referer", "referrer", "navigation type", "navigation entries", "can go back", "came from", "came from address", "activation type", "entry state", "ancestor origins", "base address", "has an opener", "window name", "a person acted"];
const firstRequest = () => {
  const lines = (heads[0] ?? "").split("\r\n").slice(1).map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 2)] as const);
  const named = (name: string) => lines.find(([held]) => held.toLowerCase() === name)?.[1] ?? "not sent";
  return { "first heads": JSON.stringify(lines.filter(([name]) => name.toLowerCase() !== "host")), "document requests": heads.length, "first request": lines.map(([name]) => name).join(", "), ...Object.fromEntries(opening.filter((name) => name.startsWith("sec-fetch") || name === "referer").map((name) => [name, named(name)])) };
};
const readers = { "reading tab": (fault?: Fault) => readTab("signed in", tab(), fault), "sign-in window": (fault?: Fault) => signInWindow(tab(), fault) };
const valuesOf = (report: unknown) => new Map(Object.entries({ ...(report as Record<string, unknown>), ...firstRequest() }).map(([name, value]) => [name, JSON.stringify(value) ?? "undefined"]));
let bad = 0;

let typed: Map<string, string> | undefined;
if (process.platform === "win32" && process.env["TYPED"] !== undefined) {
  const visit = open();
  visit.release();
  const person = Bun.spawn(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", process.env["TYPED"], "-Url", `${origin}/`], { stdin: "ignore", stdout: "inherit", stderr: "inherit" });
  typed = valuesOf(await reported(visit).catch((error: unknown) => ({ failed: String(error) })));
  await person.exited;
}

for (const [name, read] of Object.entries(readers)) {
  if (process.env["ONLY"] !== undefined && name !== process.env["ONLY"]) continue;
  const [quiet, loud] = [watched(false), watched(true)];
  const without: Array<Map<string, string>> = [];
  const withWatch: Array<Map<string, string>> = [];
  for (let round = 0; round < rounds; round += 1) {
    without.push(valuesOf((await read()).report));
    withWatch.push(
      valuesOf(
        (
          await read(quiet.fault).catch((error: unknown) => {
            console.log(`PROOF compare ended ${process.platform} ${name} round ${round}: ${String(error)}, the program says ${quiet.watch.stopped() ?? "no reason"}`);
            throw error;
          })
        ).report,
      ),
    );
  }
  const control = valuesOf((await read(loud.fault)).report);
  const names = new Set([...without, ...withWatch].flatMap((report) => [...report.keys()]));
  const seen = (reports: ReadonlyArray<Map<string, string>>, signal: string) => new Set(reports.map((report) => report.get(signal) ?? "missing"));
  const unsteady = [...names].filter((signal) => seen(without, signal).size > 1);
  const differs = [...names].filter((signal) => !unsteady.includes(signal) && [...seen(withWatch, signal)].some((value) => !seen(without, signal).has(value)));
  const heard = [...names].filter((signal) => !unsteady.includes(signal) && !seen(without, signal).has(control.get(signal) ?? "missing"));
  for (const signal of [...unsteady, ...differs]) console.log(`VALUE ${name} | ${signal} | without ${[...seen(without, signal)].join(" / ").slice(0, 400)} | with ${[...seen(withWatch, signal)].join(" / ").slice(0, 400)}`);
  for (const signal of [...names].filter((one) => /^(early|nav|visib|paint|heap|first heads|document req|size|place|window keys|resource)/.test(one))) console.log(`MORE ${name} | ${signal} | app ${[...seen(without, signal)].join(" / ").slice(0, 300)} | run ${[...seen(withWatch, signal)].join(" / ").slice(0, 300)} | typed ${(typed?.get(signal) ?? "not measured").slice(0, 300)}`);
  for (const signal of opening) console.log(`OPEN ${name} | ${signal} | app ${[...seen(without, signal)].join(" / ")} | run ${[...seen(withWatch, signal)].join(" / ")} | typed by a person ${typed?.get(signal) ?? "not measured"}`);
  const looks = quiet.sent.get("Page.createIsolatedWorld") ?? 0;
  console.log(`PROOF compare ${process.platform} ${process.arch} ${name}: ${names.size} values, ${rounds} rounds each, differ ${JSON.stringify(differs)}, unsteady without the watch ${JSON.stringify(unsteady)}, Log.enable ${quiet.sent.get("Log.enable") ?? 0}, worlds ${looks}, stops ${JSON.stringify([...quiet.stops, quiet.watch.stopped() ?? "none"])}, a loud watch differs in ${JSON.stringify(heard)}`);
  if (differs.some((signal) => !["nav confidence", "heap total", "early outer size", "early place"].includes(signal)) || (heard.length === 0 && name === "sign-in window") || looks === 0) bad += 1;
}
front.close();
await site.stop();
process.exit(bad);
