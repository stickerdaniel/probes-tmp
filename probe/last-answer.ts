// usage: last-answer <busy processes per core> <kind,...|control> [seconds per cell]
import { burning, chrome, cores, effect, limit, quantile, recorder, redact } from "./kit.ts";
const { Effect, PubSub } = effect;
const [perCore, kinds, seconds] = [Number(process.argv[2] ?? 0), (process.argv[3] ?? "control").split(","), Number(process.argv[4] ?? 5)];

const work = `let rest = 0; const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
const chain = () => { busy(20); setTimeout(chain, rest); };
const told = (data, reply) => { if (data === "ping") return reply("up"); if (typeof data === "number") return busy(data); if (data?.rest) { rest = data.rest; chain(); } if (data === "end") self.close(); };`;
const scripts: Record<string, string> = {
  "/worker.js": `${work} onmessage = ({ data }) => told(data, (x) => postMessage(x));`,
  "/shared.js": `${work} onconnect = ({ ports: [port] }) => { port.onmessage = ({ data }) => told(data, (x) => port.postMessage(x)); };`,
  "/sw.js": `${work} oninstall = () => skipWaiting(); onactivate = (e) => e.waitUntil(clients.claim()); onmessage = (e) => told(e.data === "end" ? "" : e.data, (x) => e.source.postMessage(x));`,
};
const frame = `<!doctype html><title>frame</title><p>frame</p><script>${work} onmessage = ({ data, source }) => told(data, (x) => source.postMessage(x, "*"));</script>`;
const page = `<!doctype html><title>Own</title><button id="save">Save</button><script>
let made = [], serial = 0; const pings = [];
const heard = (x) => { if (x === "up") pings.shift()?.(); };
onmessage = ({ data }) => heard(data); navigator.serviceWorker?.addEventListener("message", ({ data }) => heard(data));
const make = {
  worker: () => { const w = new Worker("/worker.js?" + serial++); w.onmessage = ({ data }) => heard(data); return { say: (x) => w.postMessage(x), end: () => w.terminate() }; },
  shared: () => { const w = new SharedWorker("/shared.js?" + serial++); w.port.onmessage = ({ data }) => heard(data); return { say: (x) => w.port.postMessage(x), end: () => w.port.postMessage("end") }; },
  iframe: () => { const f = document.createElement("iframe"); f.src = "http://s" + serial++ + ".localhost:" + location.port + "/frame"; const up = new Promise((r) => { f.onload = r; }); document.body.append(f); return { say: (x) => up.then(() => f.contentWindow.postMessage(x, "*")), end: () => f.remove() }; },
  service: () => { const own = "/s" + serial++ + "/"; const f = document.createElement("iframe"); const up = navigator.serviceWorker.register("/sw.js?" + own, { scope: own }).then(async (r) => { const w = r.installing ?? r.waiting ?? r.active; if (w.state !== "activated") await new Promise((ok) => w.addEventListener("statechange", () => w.state === "activated" && ok())); f.src = own; const loaded = new Promise((ok) => { f.onload = ok; }); document.body.append(f); await loaded; return [r, w]; }); return { say: (x) => up.then(([, w]) => w.postMessage(x)), end: () => up.then(([r]) => { f.remove(); return r.unregister(); }) }; },
};
const begin = (kind, n) => { made = Array.from({ length: n }, () => make[kind]()); return n; };
const ready = async () => { await Promise.all(made.map((m) => new Promise((r) => { pings.push(r); m.say("ping"); }))); return made.length; };
const say = (x) => made.forEach((m) => m.say(x));
const stop = () => { made.forEach((m) => m.end()); made = []; pings.length = 0; };
</script>`;
const server = Bun.serve({ port: 0, hostname: "0.0.0.0", idleTimeout: 60, fetch: (request) => {
  const { pathname } = new URL(request.url);
  const script = scripts[pathname];
  if (script !== undefined) return new Response(script, { headers: { "content-type": "text/javascript", "service-worker-allowed": "/" } });
  return new Response(pathname === "/frame" ? frame : pathname === "/" ? page : "<!doctype html><title>s</title>", { headers: { "content-type": "text/html" } });
} });
const origin = `http://127.0.0.1:${server.port}`;

type Sample = { type: string; first?: number; last?: number; how: string };
const recorded = (browser: any, tab: any, during: any) =>
  Effect.scoped(Effect.gen(function* () {
    const events = yield* browser.events;
    const calls: Array<any> = [];
    let isEnding = false;
    const call = (method: string, params?: any, sessionId?: string, ...rest: Array<any>) => Effect.suspend(() => {
      const entry: any = { method, params, sessionId, sent: performance.now() };
      if (isEnding) calls.push(entry);
      return Effect.onExit(browser.call(method, params, sessionId, ...rest), (exit: any) => Effect.sync(() => { entry.took = performance.now() - entry.sent; entry.at = performance.now(); entry.how = exit._tag === "Success" ? "answered" : JSON.stringify(exit).includes("Interrupt") ? "stopped" : "failed"; }));
    });
    const recording = yield* recorder.record({ generation: { ...browser, call }, target: tab.targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([redact.memoryCustodian("accounts", [])]), marks: recorder.makeMarks("s"), sink: { request: () => Effect.void, observed: () => Effect.void, stopped: Effect.never } });
    const startedAt = Date.now();
    yield* during;
    isEnding = true;
    const since = performance.now();
    const receipt = yield* recording.end({ startedAt, listeners: [] });
    const took = performance.now() - since;
    const types = new Map<string, string>();
    for (const { method, params } of yield* PubSub.takeUpTo(events, Number.POSITIVE_INFINITY)) {
      if (method === "Target.attachedToTarget") types.set(params.sessionId, params.targetInfo.type);
    }
    const samples: Array<Sample> = [];
    for (const of of new Set(calls.filter(({ params }) => params?.expression === "0").map(({ sessionId }) => sessionId))) {
      const own = calls.filter(({ sessionId }) => sessionId === of);
      const evaluates = own.filter(({ params }) => params?.expression === "0");
      const joins = own.find(({ method, params }) => method === "Target.setAutoAttach" && params.autoAttach === true && params.waitForDebuggerOnStart === false);
      const final = joins === undefined ? undefined : evaluates.find(({ sent }) => sent >= joins.sent);
      const first = joins === undefined ? evaluates[0] : evaluates.find(({ sent }) => sent < joins.sent);
      const how = final?.how ?? joins?.how ?? "not asked";
      samples.push({ type: types.get(of) ?? "?", how: how !== "stopped" ? how : ((final ?? joins).at - joins.sent) >= limit - 50 ? "silent" : "closed", ...(first?.how === "answered" ? { first: first.took } : {}), ...(final?.how === "answered" ? { last: final.at - joins.sent } : {}) });
    }
    return { samples, took, unheard: receipt.unheard, closed: receipt.closed };
  }));

const wanted: Record<string, string> = { worker: "worker", shared: "shared_worker", iframe: "iframe", service: "service_worker" };
const round = (x: number) => Math.round(x * 10) / 10;
const line = (what: object) => console.log(`A|${JSON.stringify(what)}`);
const summary = (all: ReadonlyArray<number>) => { const s = all.toSorted((a, b) => a - b); return { n: s.length, median: s.length ? round(quantile(s, 0.5)!) : null, p99: s.length ? round(quantile(s, 0.99)!) : null, max: s.length ? round(s.at(-1)!) : null }; };

const directly = (browser: any) => Effect.gen(function* () {
  const { targetInfos } = yield* browser.call("Target.getTargets", { filter: [{}] });
  return yield* Effect.forEach(targetInfos.filter(({ type }: any) => type === "shared_worker"), ({ targetId }: any) => Effect.gen(function* () {
    const { sessionId } = yield* browser.call("Target.attachToTarget", { targetId, flatten: true });
    const since = performance.now();
    yield* browser.call("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);
    yield* browser.call("Runtime.evaluate", { expression: "0" }, sessionId);
    const took = performance.now() - since;
    yield* Effect.ignore(browser.call("Target.detachFromTarget", { sessionId }));
    return took;
  }).pipe(Effect.option), { concurrency: "unbounded" });
});

await chrome.run(Effect.gen(function* () {
  const browser = yield* chrome.started(yield* chrome.data);
  const began = Date.now();
  console.log(`# ${process.platform} ${process.arch}, ${cores} cores, ${browser.version.product}, limit ${limit} ms, ${perCore} busy processes per core`);
  const fresh = Effect.gen(function* () { const tab = yield* chrome.tabOpened(browser, origin); yield* tab.until("typeof ready === 'function'"); return tab; });
  if (kinds[0] === "control") {
    for (const [kind, ms] of [["worker", 5000], ["iframe", 5000], ["service", 5000], ["worker", 0]] as const) {
      const tab = yield* fresh;
      yield* tab.evaluate(`begin("${kind}", 1)`);
      yield* tab.evaluate("ready()");
      const { samples, took, unheard, closed } = yield* recorded(browser, tab, Effect.andThen(tab.evaluate(ms === 0 ? "1" : `say(${ms})`), Effect.sleep(100)));
      line({ control: `${kind} busy for ${ms} ms`, limit, took: round(took), unheard, closed, samples: samples.filter(({ type }: Sample) => type === wanted[kind]).map((s: Sample) => ({ ...s, first: s.first && round(s.first), last: s.last && round(s.last) })) });
      yield* browser.call("Target.closeTarget", { targetId: tab.targetId });
    }
    return;
  }
  const calm = perCore === 0 ? () => 0 : burning(perCore, Number(process.env.BURN ?? 280));
  if (perCore > 0) yield* Effect.sleep(2000);
  for (const cell of kinds) {
    const [kind, count] = [cell.replace(/\d+$/, ""), Number(/\d+$/.exec(cell)?.[0] ?? 1)];
    for (const state of ["quiet", "working", "fresh"]) yield* Effect.gen(function* () {
      const tab = yield* fresh;
      yield* Effect.addFinalizer(() => Effect.ignore(browser.call("Target.closeTarget", { targetId: tab.targetId })));
      const evaluate = (x: string) => browser.call("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }, tab.sessionId, "45 seconds");
      if (state !== "fresh") { yield* evaluate(`begin("${kind}", ${count})`); yield* evaluate("ready()"); }
      if (state === "working") yield* evaluate(`say({ rest: ${count > 1 ? 180 : 20} })`);
      const [lasts, firsts, page, ends, hows, own]: [Array<number>, Array<number>, Array<number>, Array<number>, Record<string, number>, Array<number>] = [[], [], [], [], {}, []];
      const until = Date.now() + seconds * 1000;
      let rounds = 0;
      while (Date.now() < until || rounds < 3) {
        rounds += 1;
        const { samples, took } = yield* recorded(browser, tab, state === "fresh" ? Effect.andThen(evaluate(`begin("${kind}", ${count})`), Effect.sleep(30)) : Effect.void);
        ends.push(took);
        for (const { type, first, last, how } of samples) {
          if (type === "?" || type === "page") { if (last !== undefined) page.push(last); continue; }
          if (type !== wanted[kind]) continue;
          hows[how] = (hows[how] ?? 0) + 1;
          if (last !== undefined) lasts.push(last);
          if (first !== undefined) firsts.push(first);
        }
        if (kind === "shared") for (const one of yield* directly(browser)) if (one._tag === "Some") own.push(one.value);
        if (state === "fresh") yield* evaluate("stop()");
      }
      line({ system: process.platform, perCore, kind, count, state, rounds, hows, last: summary(lasts), first: summary(firsts), page: summary(page), end: summary(ends), ...(own.length ? { direct: summary(own) } : {}), raw: lasts.map(round), rawDirect: own.map(round), rawFirst: firsts.map(round), rawPage: page.map(round) });
    }).pipe(Effect.scoped, Effect.catchCause((cause: any) => Effect.sync(() => line({ system: process.platform, perCore, kind, count, state, failed: effect.Cause.pretty(cause).slice(0, 400) }))));
  }
  console.log(`# load processes still running at the end: ${calm()} of ${perCore * cores}`);
  console.log(`# took ${Math.round((Date.now() - began) / 1000)} s`);
}));
server.stop(true);
process.exit(0);
