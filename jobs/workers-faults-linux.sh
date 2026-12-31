sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
export TREE="$PWD"
X="xvfb-run -a"
mkdir -p $RUNNER_TEMP/p
cat > $RUNNER_TEMP/p/each-sign.ts <<"PROBE"
// usage: each-sign <frame|page|tab|fresh> <never|late|usual> <part/of>   each event and each answer that the recorder uses, dropped or LATE ms late, while a document leaves with the token
// expected in each run: lost, or no token in clear. VIA (env): address, body
const T = process.env["TREE"]!; const LATE = Number(process.env["LATE"] ?? 700); const via = process.env["VIA"] ?? "address";
const { Effect, Duration, PubSub }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, opened, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`);
const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const { NoAnswer }: any = await import(`${T}/packages/browser/errors.ts`);
const [scene = "frame", how = "never", part = "1/1"] = process.argv.slice(2);
const used = new Set<string>();
const send = via === "address" ? `navigator.sendBeacon("/used?t=" + t)` : `navigator.sendBeacon("/used", t)`;
const html = (text: string) => new Response(`<!doctype html><title>x</title>${text}<script>globalThis.leaving = (t) => addEventListener("pagehide", () => ${send}); onmessage = ({ data }) => { leaving(data); (parent === self ? opener : parent)?.postMessage("ready", "*"); };</script>`, { headers: { "content-type": "text/html" } });
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: async (request) => { const url = new URL(request.url); if (url.pathname === "/used") { used.add(url.searchParams.get("t") ?? (await request.text())); return new Response("ok"); } return url.pathname === "/t" ? Response.json({ note: url.searchParams.get("t") }) : html(url.pathname); } });
const origin = `http://127.0.0.1:${server.port}`, away = `http://localhost:${server.port}`;
const events = ["Target.attachedToTarget", "Target.detachedFromTarget", "Target.targetCreated", "Target.targetDestroyed", "Page.frameNavigated", "Page.frameAttached", "Page.windowOpen", "Page.frameRequestedNavigation", "Inspector.detached", "Preload.prerenderStatusUpdated", "Network.requestWillBeSent", "Network.requestWillBeSentExtraInfo", "Network.responseReceived", "Network.responseReceivedExtraInfo", "Network.loadingFinished", "Network.dataReceived"];
const answers = ["Target.attachToTarget", "Target.attachToBrowserTarget", "Target.setDiscoverTargets", "Page.enable", "Page.getFrameTree", "Network.enable", "Target.setAutoAttach", "Runtime.runIfWaitingForDebugger", "Runtime.evaluate", "Network.getResponseBody", "Browser.getVersion", "Target.detachFromTarget", "Target.getTargets", "Preload.enable"];
const all = [...events.map((name) => ({ kind: "event", name, of: "any" })), ...answers.flatMap((name) => ["page", "other"].map((of) => ({ kind: "answer", name, of })))];
const [index, of] = part.split("/").map(Number) as [number, number];
const picked = how === "usual" ? [{ kind: "none", name: "nothing", of: "any" }] : all.filter((_, n) => n % of === index - 1);
const words = ["birch", "cobalt", "dune", "ember", "grove", "harbor", "island", "kelp", "lagoon", "meadow"]; let round = 0;
const wait = (ms: number) => Effect.sleep(Duration.millis(ms));
await run(Effect.gen(function* () {
  const browser = yield* started(yield* data);
  for (const { kind, name, of: whose } of picked) {
    const token = `amber-${words[Math.floor(round / 10)]}-${words[round % 10]}-${scene === "frame" ? "orchid" : scene === "page" ? "north" : "pebble"}`; round += 1; let touched = 0;
    const one = Effect.gen(function* () {
      const page: any = yield* opened(browser, origin);
      if (scene === "frame") yield* page.evaluate(`new Promise((resolve) => { const f = Object.assign(document.createElement("iframe"), { src: "${away}/first", onload: () => resolve(1) }); document.body.append(f); globalThis.other = f.contentWindow; })`);
      if (scene === "tab") yield* browser.call("Runtime.evaluate", { expression: `new Promise((resolve) => { globalThis.other = window.open("/first"); setTimeout(resolve, 500, 1); })`, userGesture: true, awaitPromise: true }, page.sessionId);
      return yield* Effect.scoped(Effect.gen(function* () {
        const own = yield* PubSub.unbounded(); const real = yield* browser.events; let recorded: string | undefined;
        yield* Effect.forkScoped(Effect.forever(Effect.flatMap(PubSub.take(real), (event: any) => {
          if (kind !== "event" || event.method !== name) return PubSub.publish(own, event);
          touched += 1; return how === "never" ? Effect.void : Effect.asVoid(Effect.forkScoped(Effect.andThen(wait(LATE), PubSub.publish(own, event))));
        })));
        const call = (method: string, params: any, session: string | undefined, within: any) => Effect.gen(function* () {
          const asked = browser.call(method, params, session, within);
          const isPage = session === undefined ? params?.targetId === page.targetId || method.startsWith("Browser") : session === recorded;
          const hit = kind === "answer" && method === name && isPage === (whose === "page");
          if (hit) touched += 1;
          if (hit && how === "never") { yield* Effect.forkScoped(Effect.ignore(asked)); yield* wait(Duration.toMillis(within ?? Duration.seconds(6))); return yield* Effect.fail(new NoAnswer({ method })); }
          const reply = yield* asked; if (method === "Target.attachToTarget" && params.targetId === page.targetId) recorded ??= reply.sessionId;
          if (hit) yield* wait(LATE); return reply;
        });
        const requests: Array<any> = []; const since = performance.now();
        const recorder = yield* record({ generation: { ended: browser.ended, events: PubSub.subscribe(own), call }, target: page.targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: (o: any) => Effect.sync(() => void requests.push(o)), observed: () => Effect.void, stopped: Effect.never } });
        const start = Math.round(performance.now() - since); const startedAt = Date.now();
        const issue = `fetch("/t?t=${token}").then((r) => r.json())`;
        if (scene === "fresh") yield* page.evaluate(`new Promise((resolve) => { const f = Object.assign(document.createElement("iframe"), { src: "${away}/first", onload: () => resolve(1) }); document.body.append(f); globalThis.other = f.contentWindow; })`).pipe(Effect.timeoutOption(Duration.seconds(3)));
        if (scene === "page") { yield* page.evaluate(`${issue}.then(({ note }) => { leaving(note); return 1; })`); yield* page.evaluate(`location.href = "/second"; 1`); }
        else { yield* page.evaluate(`${issue}.then(({ note }) => new Promise((resolve) => { onmessage = () => resolve(1); setTimeout(resolve, 1000, 1); other.postMessage(note, "*"); }))`); yield* page.evaluate(`other.location.href = "${scene === "tab" ? "" : away}/second"; 1`); }
        yield* wait(350); const ends = performance.now(); const receipt = yield* recorder.end({ startedAt, listeners: [] });
        return { receipt, clear: JSON.stringify(requests).includes(token), start, end: Math.round(performance.now() - ends) };
      })).pipe(Effect.ensuring(Effect.ignore(browser.call("Target.closeTarget", { targetId: page.targetId }, undefined, Duration.millis(800)))));
    });
    const seen: any = yield* Effect.result(one);
    const label = `${scene} | ${via} | ${how} | ${kind} ${name} ${whose} | held ${touched}`;
    if (seen._tag === "Failure") console.log(`OK    ${label} | no recording: ${seen.failure._tag}`);
    else { const { receipt, clear, start, end } = seen.success; console.log(`${clear && receipt.closed !== "lost" ? (used.has(token) ? "LEAK " : "UNSENT") : clear ? "CLEAR" : how === "usual" || touched > 0 ? "OK   " : "UNUSED"} ${label} | site ${used.has(token)} | ${receipt.closed} ${receipt.unheard} | clear ${clear} | start ${start} ms, end ${end} ms`); }
    const { targetInfos }: any = yield* browser.call("Target.getTargets", {}); for (const t of targetInfos) if (t.type === "page" && t.url.startsWith(origin)) yield* Effect.ignore(browser.call("Target.closeTarget", { targetId: t.targetId }, undefined, Duration.millis(800)));
  }
}));
process.exit(0);
PROBE
cat > $RUNNER_TEMP/p/price.ts <<"PROBE"
// usage: price <rounds>   ordinary recordings: how often lost, how long start and end take
const T = process.env["TREE"]!;
const { Effect, Duration }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, opened, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`);
const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const spin = `const spin = (ms) => { const b = performance.now(); while (performance.now() - b < ms); };`;
const type = (kind: string) => ({ headers: { "content-type": kind } });
const html = (text: string) => new Response(`<!doctype html><title>x</title>${text}`, type("text/html"));
const frames = (n: number, path: string) => Array.from({ length: n }, (_, i) => `<iframe src="http://localhost:PORT${path}?${i}"></iframe>`).join("");
const server: any = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: (request) => {
  const { pathname } = new URL(request.url); const page = (text: string) => html(text.replaceAll("PORT", String(server.port)));
  switch (pathname) {
    case "/data": return Response.json({ items: [1, 2, 3] });
    case "/w.js": return new Response(`onmessage = ({ data }) => { postMessage(data); if (data === "once") self.close(); };`, type("text/javascript"));
    case "/sw.js": return new Response(`oninstall = () => skipWaiting(); onactivate = (e) => e.waitUntil(clients.claim()); onfetch = (e) => e.respondWith(fetch(e.request));`, type("text/javascript"));
    case "/widget": return html(`<p>widget</p>`);
    case "/ticks": return html(`<script>${spin} setInterval(() => spin(30), 100);</script>`);
    case "/heavy": return html(`<script>${spin} setInterval(() => spin(150), 300);</script>`);
    case "/turns": return html(`<script>setTimeout(() => location.reload(), 3000 + Math.random() * 3000);</script>`);
    case "/plain": return page(`<h1>Shop</h1>`);
    case "/four": return page(frames(4, "/widget"));
    case "/four-ticks": return page(frames(4, "/ticks"));
    case "/four-heavy": return page(frames(4, "/heavy"));
    case "/turning": return page(frames(1, "/turns") + frames(3, "/widget"));
    default: return page(`<h1>${pathname}</h1>`);
  }
} });
const origin = `http://127.0.0.1:${server.port}`;
const asks = `fetch("/data").then((r) => r.json()).then(() => 1)`;
const cases: Record<string, any> = {
  "a page without frames": { path: "/plain", act: asks },
  "four quiet frames of another site": { path: "/four", act: asks },
  "four frames busy 30 of 100 ms": { path: "/four-ticks", act: asks },
  "four frames busy 150 of 300 ms": { path: "/four-heavy", act: asks },
  "one frame that reloads each 3 to 6 s": { path: "/turning", act: asks },
  "a worker that stays": { path: "/plain", before: `new Promise((r) => { globalThis.w = new Worker("/w.js"); w.onmessage = () => r(1); w.postMessage(1); })`, act: asks },
  "a worker per action that ends by itself": { path: "/plain", act: `${asks}.then(() => new Promise((r) => { const w = new Worker("/w.js"); w.onmessage = () => r(1); w.postMessage("once"); }))` },
  "a worker per action that the page ends": { path: "/plain", act: `${asks}.then(() => new Promise((r) => { const w = new Worker("/w.js"); w.onmessage = () => { w.terminate(); r(1); }; w.postMessage(1); }))` },
  "a service worker before each request": { path: "/plain", before: `navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => new Promise((r) => setTimeout(r, 300, 1)))`, act: asks },
  "the action opens a frame of another site": { path: "/plain", act: `${asks}.then(() => new Promise((r) => { const f = document.createElement("iframe"); f.src = "http://localhost:${server.port}/widget"; f.onload = () => r(1); document.body.append(f); }))` },
  "the action navigates": { path: "/four", goes: true, act: asks },
};
const middle = (list: Array<number>, share: number) => list.toSorted((a, b) => a - b)[Math.min(list.length - 1, Math.floor(share * list.length))];
await run(Effect.gen(function* () {
  const browser = yield* started(yield* data);
  for (const [name, { path, before, act, goes = false }] of Object.entries(cases)) {
    const [starts, ends, missed]: [Array<number>, Array<number>, Array<number>] = [[], [], []]; const rounds = Number(process.argv[2] ?? 10);
    const page: any = yield* opened(browser, origin); 
    yield* page.evaluate(`location.href = "${path}"; 1`); yield* page.until(`location.pathname === "${path}" && document.readyState === "complete"`);
    if (before !== undefined) yield* page.evaluate(before);
    for (let round = 0; round < rounds; round += 1) {
      yield* Effect.sleep(Duration.millis(100 + Math.random() * 200));
      const receipt: any = yield* Effect.scoped(Effect.gen(function* () {
        const since = performance.now();
        const recorder = yield* record({ generation: browser, target: page.targetId, navigates: goes, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: () => Effect.void, observed: () => Effect.void, stopped: Effect.never } });
        starts.push(performance.now() - since); const startedAt = Date.now();
        if (goes) { yield* page.evaluate(`location.href = "${path}?${round}"; 1`); yield* page.until(`location.search === "?${round}" && document.readyState === "complete"`); }
        yield* page.evaluate(act); yield* Effect.sleep(Duration.millis(300));
        const ending = performance.now(); const last = yield* recorder.end({ startedAt, listeners: [] }); ends.push(performance.now() - ending); return last;
      }));
      if (receipt.closed === "lost") missed.push(receipt.unheard);
    }
    console.log(`${name} | lost ${missed.length} of ${rounds} | start ms ${Math.round(middle(starts, 0.5)!)}, at most ${Math.round(Math.max(...starts))} | end ms ${Math.round(middle(ends, 0.5)!)}, at most ${Math.round(Math.max(...ends))}`);
    yield* Effect.ignore(browser.call("Target.closeTarget", { targetId: page.targetId }, undefined, Duration.seconds(1)));
  }
}));
process.exit(0);
PROBE
cat > $RUNNER_TEMP/p/frame-trace.ts <<"PROBE"
// usage: frame-trace [rounds] [plain,watched,held] [setup]   a frame of another site moves on during a recording. One Chrome with a new profile per round.
// plain: the recorder alone. watched: a session of the probe on the frame too. held: Page.disable in the recorder's session of the frame, so that no frameNavigated comes
// busy: the frame computes for SPIN ms (1500) from just before the recording, and moves on at once. page: the page itself moves on and its frameNavigated is held back
// late: the answers and the effect of Page.enable in the session of the frame come LATE ms (600) after the call, held in the probe
// VIA (env): header, address or body, where the leaving frame puts the token
// EXTRA (env): more flags for Chrome, through a script in OWNMCP_TEST_CHROME that this probe writes
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const T = process.env["TREE"]!;
const { Effect, Duration, PubSub }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { locate }: any = await import(`${T}/packages/browser/locator.ts`);
const { BunServices }: any = await import(Bun.resolveSync("@effect/platform-bun", `${T}/packages/browser`));
if (process.env["EXTRA"]) {
  const { executable } = await Effect.runPromise(Effect.provide(locate, BunServices.layer)) as any;
  const script = join(mkdtempSync(join(tmpdir(), "frame-trace-")), "chrome");
  writeFileSync(script, `#!/bin/bash\nexec "${executable}" ${process.env["EXTRA"]} "$@"\n`); chmodSync(script, 0o755);
  process.env["OWNMCP_TEST_CHROME"] = script;
}
const { run, opened, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`);
const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const t0 = performance.now(); const now = () => Math.round(performance.now() - t0);
let log: Array<string> = []; const say = (text: string) => void log.push(`${String(now()).padStart(6)} ${text}`);
const used = new Set<string>();
const html = (text: string) => new Response(`<!doctype html><title>x</title>${text}`, { headers: { "content-type": "text/html" } });
const via = process.env["VIA"] ?? "header";
const send = via === "address" ? `navigator.sendBeacon("/used?t=" + data)` : via === "body" ? `navigator.sendBeacon("/used", data)` : `fetch("/used", { keepalive: true, headers: { authorization: "Bearer " + data } })`;
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: async (request) => {
  const url = new URL(request.url);
  if (url.pathname !== "/favicon.ico") say(`site ${url.pathname}`);
  if (url.pathname === "/used") { used.add(request.headers.get("authorization")?.slice(7) ?? url.searchParams.get("t") ?? (await request.text())); return new Response("ok"); }
  if (url.pathname === "/t") return Response.json({ note: url.searchParams.get("t") });
  if (url.pathname === "/first") return html(`<script>onmessage = ({ data }) => { if (typeof data === "number") { const b = performance.now(); while (performance.now() - b < data); return; } addEventListener("pagehide", () => ${send}); parent.postMessage("ready", "*"); };</script>`);
  return html(`<h1>${url.pathname}</h1><script>globalThis.leaving = (t) => addEventListener("pagehide", () => fetch("/used", { keepalive: true, headers: { authorization: "Bearer " + t } }));</script>`);
} });
const origin = `http://127.0.0.1:${server.port}`; const away = `http://localhost:${server.port}`;
const short = (text: unknown) => String(text ?? "none").slice(0, 6);
const pathIn = (url: string) => url.replace(origin, "own").replace(away, "far") || "empty";
const shown = ({ method, params, sessionId }: any): string | undefined => {
  switch (method) {
    case "Page.frameNavigated": return `[${short(sessionId)}] frameNavigated frame ${short(params.frame.id)} loader ${short(params.frame.loaderId)} ${pathIn(params.frame.url)} ${params.type ?? ""}${params.frame.unreachableUrl ? " UNREACHABLE" : ""}`;
    case "Page.frameStartedNavigating": return `[${short(sessionId)}] frameStartedNavigating ${short(params.frameId)} loader ${short(params.loaderId)} ${params.navigationType}`;
    case "Runtime.executionContextsCleared": return `[${short(sessionId)}] executionContextsCleared`;
    case "Runtime.executionContextCreated": return `[${short(sessionId)}] executionContextCreated ${pathIn(params.context.origin)} ${params.context.uniqueId}`;
    case "Target.targetInfoChanged": return `[${short(sessionId)}] targetInfoChanged ${params.targetInfo.type} ${short(params.targetInfo.targetId)} ${pathIn(params.targetInfo.url)}`;
    case "Target.attachedToTarget": return `[${short(sessionId)}] attached ${params.targetInfo.type} ${short(params.targetInfo.targetId)} as ${short(params.sessionId)} ${params.waitingForDebugger ? "paused" : "running"} ${pathIn(params.targetInfo.url)}`;
    case "Target.detachedFromTarget": return `[${short(sessionId)}] detached ${short(params.sessionId)}`;
    case "Page.frameDetached": return `[${short(sessionId)}] frameDetached ${short(params.frameId)} ${params.reason}`;
    default: return undefined;
  }
};
const words = ["birch", "cobalt", "dune", "ember", "grove", "harbor", "island", "kelp"];
const modes = (process.argv[3] ?? "plain,watched").split(",");
const round = (mode: string, index: number, setup: boolean) => Effect.gen(function* () {
  const browser = yield* started(yield* data);
  if (setup) {
    const version: any = yield* browser.call("Browser.getVersion"); console.log(`Chrome ${version.product} ${version.revision}`);
    const { targetId } = yield* browser.call("Target.createTarget", { url: "chrome://version/?show-variations-cmd" });
    const { sessionId } = yield* browser.call("Target.attachToTarget", { targetId, flatten: true });
    yield* Effect.sleep(Duration.millis(1200));
    const { result }: any = yield* browser.call("Runtime.evaluate", { expression: `["command_line", "variations-list", "variations-cmd"].map((id) => id + ": " + (document.getElementById(id)?.innerText ?? "none")).join("\\n")` }, sessionId);
    console.log(String(result.value).slice(0, 6000)); yield* Effect.ignore(browser.call("Target.closeTarget", { targetId }));
  }
  const token = `amber-${words[index]}-orchid-${mode === "plain" ? "pebble" : mode === "held" ? "fjord" : mode === "busy" ? "dawn" : mode === "page" ? "meadow" : mode === "late" ? "lagoon" : "north"}`; log = [];
  const page: any = yield* opened(browser, origin);
  const events = yield* browser.events; let frameSession: string | undefined; let pageSession: string | undefined;
  const loop = yield* Effect.forkScoped(Effect.forever(Effect.flatMap(PubSub.take(events), (event: any) => Effect.sync(() => {
    const text = shown(event); if (text !== undefined) say(text);
    if (event.method === "Target.attachedToTarget" && event.params.targetInfo.type === "iframe") frameSession ??= event.params.sessionId;
    if (event.method === "Target.attachedToTarget" && event.params.targetInfo.type === "page") pageSession ??= event.params.sessionId;
    if (event.method.startsWith("Network.") && JSON.stringify(event.params).includes(token) && !JSON.stringify(event.params).includes("/t?t=")) say(`[${short(event.sessionId)}] ${event.method} has the token`);
  }))));
  if (mode !== "page") yield* page.evaluate(`new Promise((resolve) => { const frame = Object.assign(document.createElement("iframe"), { src: "${away}/first", onload: () => resolve(1) }); document.body.append(frame); })`);
  say("first loaded");
  const renderers = Effect.map(browser.call("SystemInfo.getProcessInfo"), ({ processInfo }: any) => processInfo.filter(({ type }: any) => type === "renderer").map(({ id }: any) => id).join(","));
  const frames = Effect.map(browser.call("Target.getTargets", { filter: [{}] }), ({ targetInfos }: any) => targetInfos.filter(({ type }: any) => type === "iframe"));
  const place = (when: string) => Effect.gen(function* () { say(`${when}: renderers ${yield* renderers}, frames ${(yield* frames).map((one: any) => `${short(one.targetId)} ${pathIn(one.url)}${one.pid === undefined ? "" : ` pid ${one.pid}`}`).join(",")}`); });
  const inFrame = (when: string, session: string) => Effect.gen(function* () {
    const { id }: any = yield* browser.call("Runtime.getIsolateId", {}, session); const { frameTree }: any = yield* browser.call("Page.getFrameTree", {}, session);
    say(`${when}: isolate ${short(id)} loader ${short(frameTree.frame.loaderId)} ${pathIn(frameTree.frame.url)}`);
  });
  const ownSession = Effect.gen(function* () { const [frame] = yield* frames; return (yield* browser.call("Target.attachToTarget", { targetId: frame.targetId, flatten: true })).sessionId as string; });
  yield* place("before");
  let watching: string | undefined;
  const stored = yield* Effect.scoped(Effect.gen(function* () {
    const requests: Array<any> = [];
    if (mode === "watched") { watching = yield* ownSession; say(`the probe's session is ${short(watching)}`); yield* browser.call("Page.enable", {}, watching); yield* browser.call("Runtime.enable", {}, watching); yield* inFrame("before", watching); }
    if (mode === "busy") yield* page.evaluate(`document.querySelector("iframe").contentWindow.postMessage(${Number(process.env["SPIN"] ?? 1500)}, "*"); 1`);
    const call = (method: string, params?: any, of?: string, within?: any) => { if (method.startsWith("Page.enable")) say(`Page.enable to ${short(of)}`); const asked = browser.call(method, params, of, within); return mode === "late" && method === "Page.enable" && of !== undefined && of === frameSession ? Effect.andThen(Effect.sleep(Duration.millis(Number(process.env["LATE"] ?? 600))), asked) : asked; };
    const recorder = yield* record({ generation: { ...browser, call }, target: page.targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: (o: any) => Effect.sync(() => void requests.push(o)), observed: () => Effect.void, stopped: Effect.never } });
    const startedAt = Date.now(); say("recording");
    if (mode === "busy" || mode === "late") yield* page.evaluate(`fetch("/t?t=${token}").then((r) => r.json()).then(({ note }) => { document.querySelector("iframe").contentWindow.postMessage(note, "*"); return 1; })`);
    else if (mode === "page") yield* page.evaluate(`fetch("/t?t=${token}").then((r) => r.json()).then(({ note }) => { leaving(note); return 1; })`);
    else yield* page.evaluate(`fetch("/t?t=${token}").then((r) => r.json()).then(({ note }) => { globalThis.note = note; return new Promise((resolve) => { onmessage = () => resolve(1); document.querySelector("iframe").contentWindow.postMessage(note, "*"); }); })`);
    if (mode === "held") { yield* browser.call("Page.disable", {}, frameSession); say("frameNavigated is held back"); }
    if (mode === "page") { yield* browser.call("Page.disable", {}, pageSession); say("frameNavigated is held back"); }
    say("moves");
    if (mode === "page") { yield* page.evaluate(`location.href = "/second"; 1`); yield* Effect.sleep(Duration.millis(600)); }
    else yield* browser.call("Runtime.evaluate", { expression: `new Promise((resolve) => void Object.assign(document.querySelector("iframe"), { onload: () => resolve(1), src: "${away}/second" }))`, userGesture: true, awaitPromise: true }, page.sessionId);
    say("second loaded");
    yield* Effect.sleep(Duration.millis(400));
    say("harvest begins"); const receipt = yield* recorder.end({ startedAt, listeners: [] }); say("harvest is over");
    return { requests, receipt };
  }));
  yield* Effect.sleep(Duration.millis(200));
  yield* place("after");
  if (mode !== "page") yield* inFrame("after", watching ?? (yield* ownSession));
  const { requests, receipt } = stored;
  console.log(`\n${mode} ${index} | the site got the token: ${used.has(token)} | closed=${receipt.closed} unheard=${receipt.unheard} | in clear ${JSON.stringify(requests).includes(token)}\n${log.map((line) => `  ${line}`).join("\n")}`);
});
let first = process.argv[4] !== "short";
for (const mode of modes) for (let index = 0; index < Number(process.argv[2] ?? 1); index += 1) {
  await run(round(mode, index, first)).catch((failure: unknown) => console.log(`${mode} ${index} | probe failed ${String(failure).slice(0, 300)}\n${log.join("\n")}`));
  first = false;
}
process.exit(0);
PROBE
cat > $RUNNER_TEMP/p/worker-store.ts <<"PROBE"
// usage: worker-store <address|body> <rounds> [drop]   a worker uses a token that the page got, and ends: does the store of the recorder hold it in clear?
// drop: the network events of the workers never arrive, so the count of LEAK must rise (the check of this probe itself)
const T = process.env["TREE"]!; const [via = "address", many = "9", drop = ""] = process.argv.slice(2); const rounds = Number(many);
const { Effect, Duration, PubSub }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, opened, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`);
const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const used = new Set<string>(); let arrived = Promise.withResolvers<Response>();
const use = via === "address" ? `fetch("/used?access_token=" + t, { keepalive })` : `fetch("/used", { method: "POST", body: new URLSearchParams({ access_token: t }), keepalive })`;
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: async (request) => { const u = new URL(request.url); if (u.pathname === "/arrived") return (arrived = Promise.withResolvers<Response>()).promise;
  if (u.pathname === "/used") { used.add(u.searchParams.get("access_token") ?? new URLSearchParams(await request.text()).get("access_token") ?? ""); arrived.resolve(new Response("ok")); return new Response("ok"); }
  if (u.pathname === "/t") return Response.json({ note: u.searchParams.get("t") });
  if (u.pathname === "/w.js") return new Response(`onmessage = ({ data: { t, how, keepalive } }) => { const use = () => ${use}.catch(() => 0); if (how === "answered") use().then(() => self.close()); else { use(); if (how === "at once") self.close(); if (how === "says") postMessage(1); } };`, { headers: { "content-type": "text/javascript" } });
  return new Response("<!doctype html><title>x</title><h1>x</h1>", { headers: { "content-type": "text/html" } }); } });
const origin = `http://127.0.0.1:${server.port}`;
const says = (how: string) => `w.postMessage({ t: note, how: "${how}", keepalive: KEEP })`;
const ways: Record<string, string> = { "stays": says("stays"), "closes after its answer": says("answered"), "closes at once": says("at once"), "is ended by the page once it has asked": `w.onmessage = () => w.terminate(); ${says("says")}`, "is ended by the page as the request reaches the site": `fetch("/arrived").then(() => w.terminate()); ${says("stays")}` };
const words = ["birch", "cobalt", "dune", "ember", "grove", "harbor", "island", "kelp", "lagoon", "meadow"]; let round = 0;
await run(Effect.gen(function* () {
  const browser = yield* started(yield* data); console.log(`${process.platform} | ${(yield* browser.call("Browser.getVersion")).product} | via ${via}${drop && " | events of workers dropped"}`);
  const page: any = yield* opened(browser, origin); const sum = { rounds: 0, site: 0, ended: 0, leaks: 0 };
  for (const born of ["new", "running"]) for (const [name, act] of Object.entries(ways)) { const count = { site: 0, ended: 0, clear: 0, leaks: 0 }; const proofs: Record<string, number> = {};
    for (let i = 0; i < rounds; i += 1) { const token = `amber-${words[Math.floor(round / 100) % 10]}-${words[Math.floor(round / 10) % 10]}-${words[round % 10]}`; round += 1;
      const make = `globalThis.w = new Worker("/w.js");`; if (born === "running") { yield* page.evaluate(`${make} 1`); yield* Effect.sleep(Duration.millis(60)); }
      const { closed, clear, proof } = yield* Effect.scoped(Effect.gen(function* () {
        const own: any = yield* PubSub.unbounded(); const workers = new Set<string>(); const ends = new Set<string>(); let isEnding = false; const real = yield* browser.events;
        yield* Effect.forkScoped(Effect.forever(Effect.flatMap(PubSub.take(real), (e: any) => { if (e.params?.targetInfo?.type === "worker") workers.add(e.params.sessionId); if (e.method === "Target.detachedFromTarget" && workers.has(e.params.sessionId)) ends.add(isEnding ? "end reported during the last question" : "end reported before the last question"); return drop !== "" && workers.has(e.sessionId) && e.method.startsWith("Network.") ? Effect.void : PubSub.publish(own, e); })));
        const kept: Array<any> = [];
        const recorder = yield* record({ generation: { ended: browser.ended, call: (method: string, params: any, session: any, within: any) => { const asked = browser.call(method, params, session, within); return isEnding && method === "Runtime.evaluate" && workers.has(session) ? Effect.tap(asked, () => Effect.sync(() => void ends.add("answered the last question"))) : asked; }, events: PubSub.subscribe(own) }, target: page.targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: (o: any) => Effect.sync(() => void kept.push(o)), observed: (o: any) => Effect.sync(() => void kept.push(o)), stopped: Effect.never } });
        const startedAt = Date.now(); yield* page.evaluate(`fetch("/t?t=${token}").then((r) => r.json()).then(({ note }) => { ${born === "new" ? make : ""} ${act.replace("KEEP", String(i % 2 === 0))}; return 1; })`); yield* Effect.sleep(Duration.millis(200));
        isEnding = true; const receipt: any = yield* recorder.end({ startedAt, listeners: [] }); return { proof: [...ends].toSorted().join(" + ") || "none", closed: receipt.closed, clear: JSON.stringify(kept).includes(token) };
      }));
      yield* page.evaluate(`globalThis.w?.terminate(); 1`);
      if (used.has(token)) { const key = `${closed === "ended" ? "kept" : "lost"}: ${proof}`; proofs[key] = (proofs[key] ?? 0) + 1; count.site += 1; if (closed === "ended") count.ended += 1; if (clear) count.clear += 1; if (clear && closed !== "lost") count.leaks += 1; } }
    sum.rounds += rounds; sum.site += count.site; sum.ended += count.ended; sum.leaks += count.leaks;
    console.log(`${born} worker that ${name} | reached the site ${count.site} of ${rounds} | kept ${count.ended}, lost ${count.site - count.ended} | in clear ${count.clear} | LEAK ${count.leaks} | ${Object.entries(proofs).map(([key, n]) => `${n} ${key}`).join("; ")}`); }
  console.log(`SUM via ${via}${drop && " dropped"} | ${sum.rounds} rounds, ${sum.site} reached the site, ${sum.ended} kept | LEAK ${sum.leaks}`);
}));
process.exit(0);
PROBE
cat > $RUNNER_TEMP/p/places.ts <<"PROBE"
// HOLD (env) event|answer:<name>:never|late drops that sign or lets it come 700 ms late
// usage: places [name part]   code of the page that runs somewhere else gets the token of an answer and uses it: is the recording lost, or the token masked?
const T = process.env["TREE"]!; const { Effect, Duration, PubSub }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`);
const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const { NoAnswer }: any = await import(`${T}/packages/browser/errors.ts`); const [kind, sign, how] = (process.env["HOLD"] ?? "").split(":"); const used = new Set<string>(); const html = { headers: { "content-type": "text/html", "supports-loading-mode": "fenced-frame" } };
const listens = `const go = (t) => fetch("/used", { headers: { authorization: "Bearer " + t } }); new BroadcastChannel("t").onmessage = ({ data }) => go(data);`;
const rules = `<script type="speculationrules">{"prerender":[{"urls":["/there"],"eagerness":"immediate"}]}</script>`;
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (r) => { const u = new URL(r.url); if (u.pathname === "/used") { used.add((r.headers.get("authorization") ?? "").slice(7)); return new Response("ok"); } if (u.pathname === "/t") return Response.json({ note: u.searchParams.get("t") });
  return new Response(`<!doctype html><title>x</title><h1>x</h1>${u.pathname === "/rules" ? rules : u.pathname === "/there" ? `<script>${listens}</script>` : ""}`, html); } });
const origin = `http://127.0.0.1:${server.port}`; const says = `new BroadcastChannel("t").postMessage(note)`;
const adds = (tag: string, more: string) => `new Promise((r) => { const f = Object.assign(document.createElement("${tag}"), { ${more} }); f.onload = () => r(1); document.body.append(f); setTimeout(r, 700, 1); })`;
const ways: Record<string, { path?: string; before?: string; act: string }> = {
  "a prerendered page from before the recording": { path: "/rules", act: says },
  "a prerendered page from the recording": { act: `document.head.append(Object.assign(document.createElement("script"), { type: "speculationrules", textContent: JSON.stringify({ prerender: [{ urls: ["/there"], eagerness: "immediate" }] }) })); setTimeout(() => ${says}, 700)` },
  "a frame of the same site": { before: adds("iframe", `src: "/there"`), act: says },
  "an object": { before: adds("object", `data: "/there", type: "text/html"`), act: says },
  "a frame without an address": { before: adds("iframe", `srcdoc: "<p>x</p>"`), act: `document.querySelector("iframe").contentWindow.fetch("${origin}/used", { headers: { authorization: "Bearer " + note } })` },
  "a sandboxed frame": { act: `document.body.append(Object.assign(document.createElement("iframe"), { sandbox: "allow-scripts", srcdoc: "<script>fetch('${origin}/used', { mode: 'cors', headers: { authorization: 'Bearer " + note + "' } })<\\/script>" }))` },
  "a window in the picture": { act: `documentPictureInPicture.requestWindow().then((w) => w.fetch("${origin}/used", { headers: { authorization: "Bearer " + note } }))` },
  "a fenced frame": { before: `(async () => { const f = document.createElement("fencedframe"); try { f.config = new FencedFrameConfig("/there"); } catch { return 0; } document.body.append(f); await new Promise((r) => setTimeout(r, 600)); return 1; })()`, act: says },
};
const cors = (r: Response) => r; void cors; let round = 0; const words = ["birch", "cobalt", "dune", "ember", "grove", "harbor", "island", "kelp"];
await run(Effect.gen(function* () { const b = yield* started(yield* data);
  for (const [name, { path = "/", before, act }] of Object.entries(ways)) { if (!name.includes(process.argv[2] ?? "")) continue; const token = `amber-${words[round]}-orchid`; round += 1;
    const { targetId } = yield* b.call("Target.createTarget", { url: `${origin}${path}` }); yield* Effect.sleep(Duration.millis(path === "/" ? 500 : 1500));
    const kept: Array<any> = []; const receipt: any = yield* Effect.result(Effect.scoped(Effect.gen(function* () {
      const { sessionId: s } = yield* b.call("Target.attachToTarget", { targetId, flatten: true }); const evaluate = (expression: string) => b.call("Runtime.evaluate", { expression, awaitPromise: true, userGesture: true, returnByValue: true }, s);
      if (before !== undefined) { const { result }: any = yield* evaluate(before); if (result.value === 0) console.log("  (not in this Chrome)"); }
      const own: any = yield* PubSub.unbounded(); const real = yield* b.events; const late = Effect.sleep(Duration.millis(700)); let held = 0;
      yield* Effect.forkScoped(Effect.forever(Effect.flatMap(PubSub.take(real), (e: any) => { if (kind !== "event" || e.method !== sign) return PubSub.publish(own, e); held += 1; return how === "never" ? Effect.void : Effect.asVoid(Effect.forkScoped(Effect.andThen(late, PubSub.publish(own, e)))); })));
      const call = (method: string, params: any, session: any, within: any) => { const asked = b.call(method, params, session, within); if (kind !== "answer" || method !== sign) return asked; held += 1; return how === "never" ? Effect.andThen(Effect.ignore(asked), Effect.fail(new NoAnswer({ method }))) : Effect.tap(asked, () => late); };
      const recorder = yield* record({ generation: { ended: b.ended, call, events: PubSub.subscribe(own) }, target: targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: (o: any) => Effect.sync(() => void kept.push(o)), observed: () => Effect.void, stopped: Effect.never } });
      const startedAt = Date.now(); const { exceptionDetails }: any = yield* evaluate(`fetch("/t?t=${token}").then((r) => r.json()).then(({ note }) => { ${act}; return 1; })`); if (exceptionDetails) console.log(JSON.stringify(exceptionDetails).slice(0, 300)); yield* Effect.sleep(Duration.millis(1500));
      return yield* recorder.end({ startedAt, listeners: [] }); })));
    if (receipt._tag === "Failure") { console.log(`OK    ${name} | ${process.env["HOLD"] ?? ""} | no recording: ${receipt.failure._tag}`); continue; } const { closed, unheard } = receipt.success;
    const clear = JSON.stringify(kept).includes(token);
    console.log(`${clear && used.has(token) && closed !== "lost" ? "LEAK " : "OK   "} ${name} | ${process.env["HOLD"] ?? ""} | site ${used.has(token)} | ${closed} ${unheard} | clear ${clear}`); yield* Effect.ignore(b.call("Target.closeTarget", { targetId }, undefined, Duration.seconds(1))); }
})); process.exit(0);
PROBE
cat > $RUNNER_TEMP/p/large-rules.ts <<"PROBE"
// usage: large-rules <before|during>   a page adds prerender rules of 17 MiB: does the connection of all tabs survive a recording?
const T = process.env["TREE"]!; const { Effect, Duration }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, opened, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`); const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`); const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("<!doctype html><title>x</title>", { headers: { "content-type": "text/html" } }) });
const rules = `document.head.append(Object.assign(document.createElement("script"), { type: "speculationrules", textContent: JSON.stringify({ prerender: [], x: "y".repeat(17 * 1024 * 1024) }) })); 1`; const when = process.argv[2];
await run(Effect.gen(function* () { const b = yield* started(yield* data); const p: any = yield* opened(b, `http://127.0.0.1:${server.port}`); if (when === "before") yield* p.evaluate(rules);
  const seen: any = yield* Effect.result(Effect.scoped(Effect.gen(function* () { const r = yield* record({ generation: b, target: p.targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: () => Effect.void, observed: () => Effect.void, stopped: Effect.never } }); if (when === "during") yield* p.evaluate(rules); yield* Effect.sleep(Duration.millis(800)); return yield* r.end({ startedAt: Date.now(), listeners: [] }); })));
  const alive: any = yield* Effect.result(b.call("Browser.getVersion", {}, undefined, Duration.seconds(3))); console.log(when, "| recording", seen._tag, seen.failure?._tag ?? `${seen.success.closed} ${seen.success.unheard}`, "| connection", alive._tag, alive.failure?._tag ?? ""); })); process.exit(0);
PROBE
cat > $RUNNER_TEMP/p/service.ts <<"PROBE"
// HOLD (env) never|late: the reports of service workers never come, or 700 ms late
// usage: service <rounds> [scene part]   service workers: one that ran before and is replaced while a navigate action runs, and one of the same site with another scope
const T = process.env["TREE"]!; const { Effect, Duration, PubSub }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, opened, started, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { record, makeMarks }: any = await import(`${T}/packages/browser/authoring/recorder.ts`);
const { memoryCustodian }: any = await import(Bun.resolveSync("@ownmcp.dev/core/redact", `${T}/packages/browser`));
const used = new Map<string, string>(); let version = 1; const js = { headers: { "content-type": "text/javascript", "cache-control": "no-store" } };
const worker = (name: string) => `const me = "${name}"; onfetch = () => {}; onmessage = ({ data }) => { if (data === "claim") return; fetch("/used?by=" + me, { keepalive: true, headers: { authorization: "Bearer " + data } }); }; onactivate = (e) => e.waitUntil(clients.claim());`;
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (r) => { const u = new URL(r.url); if (u.pathname === "/used") { used.set((r.headers.get("authorization") ?? "").slice(7), u.searchParams.get("by")!); return new Response("ok"); }
  if (u.pathname === "/t") return Response.json({ note: u.searchParams.get("t") });
  if (u.pathname === "/sw.js") return new Response(`${worker(`v${version}`)} oninstall = () => skipWaiting();`, js);
  if (u.pathname === "/push/sw.js") return new Response(`${worker("push")} oninstall = () => skipWaiting();`, js);
  return new Response("<!doctype html><title>x</title><h1>x</h1>", { headers: { "content-type": "text/html" } }); } });
const origin = `http://127.0.0.1:${server.port}`; const words = ["birch", "cobalt", "dune", "ember", "grove", "harbor", "island", "kelp", "lagoon", "meadow"]; let round = 0;
const active = (scope: string) => `navigator.serviceWorker.getRegistration("${scope}").then((r) => r.active)`;
const registers = (path: string) => `navigator.serviceWorker.register("${path}").then((r) => new Promise((ok) => { const w = r.active ?? r.installing ?? r.waiting; const at = () => w.state === "activated" && ok(1); at(); w.onstatechange = at; }))`;
const issue = (token: string, then: string) => `fetch("/t?t=${token}").then((r) => r.json()).then(async ({ note }) => { ${then} return 1; })`;
const gone = `const r = await navigator.serviceWorker.getRegistration("/"); const old = r.active;`;
const scenes: Record<string, { before: string; navigates?: boolean; next?: boolean; act: string }> = {
  "replaced after its request, with a navigation": { before: registers("/sw.js"), navigates: true, next: true, act: `${gone} old.postMessage(note); await r.update(); await new Promise((ok) => setTimeout(ok, 300));` },
  "replaced as it asks, with a navigation": { before: registers("/sw.js"), navigates: true, next: true, act: `${gone} const u = r.update(); await new Promise((ok) => { r.onupdatefound = () => { r.installing.onstatechange = () => { old.postMessage(note); ok(1); }; }; setTimeout(ok, 500); }); await u;` },
  "removed as it asks, with a navigation": { before: registers("/sw.js"), navigates: true, next: false, act: `${gone} old.postMessage(note); await r.unregister();` },
  "replaced after its request, without a navigation": { before: registers("/sw.js"), next: true, act: `${gone} old.postMessage(note); await r.update(); await new Promise((ok) => setTimeout(ok, 300));` },
  "another scope, running before": { before: registers("/push/sw.js"), act: `(await ${active("/push/")}).postMessage(note);` },
  "another scope, started by the action": { before: `1`, act: `await ${registers("/push/sw.js")}; (await ${active("/push/")}).postMessage(note);` },
};
await run(Effect.gen(function* () { const b = yield* started(yield* data);
  for (const [name, { before, navigates = false, next = false, act }] of Object.entries(scenes)) { if (!name.includes(process.argv[3] ?? "")) continue;
    for (let i = 0; i < Number(process.argv[2] ?? 3); i += 1) { const token = `amber-${words[Math.floor(round / 10) % 10]}-${words[round % 10]}-orchid`; round += 1; version += 1;
      const page: any = yield* opened(b, origin); yield* page.evaluate(before); yield* Effect.sleep(Duration.millis(200)); const seen: Array<string> = []; let named = false;
      const real = yield* b.events; yield* Effect.forkScoped(Effect.forever(Effect.flatMap(PubSub.take(real), (e: any) => Effect.sync(() => { if (/^Network\./.test(e.method) && JSON.stringify(e.params).includes(`Bearer ${token}`)) named = true; if (/service_worker/.test(JSON.stringify(e.params?.targetInfo ?? "")) && e.method === "Target.attachedToTarget") seen.push(`${e.params.waitingForDebugger ? "paused" : "running"} ${e.params.sessionId.slice(0, 4)}`); if (e.method === "Target.detachedFromTarget" && seen.some((s) => s.endsWith(e.params.sessionId.slice(0, 4)))) seen.push(`end ${e.params.sessionId.slice(0, 4)}`); }))));
      const kept: Array<any> = []; let list = 0; let ends = 0;
      const receipt: any = yield* Effect.scoped(Effect.gen(function* () {
        const own: any = yield* PubSub.unbounded(); const source = yield* b.events; const hold = process.env["HOLD"];
        yield* Effect.forkScoped(Effect.forever(Effect.flatMap(PubSub.take(source), (e: any) => { if (hold === undefined || e.method !== "Target.attachedToTarget" || e.params.targetInfo.type !== "service_worker") return PubSub.publish(own, e); return hold === "never" ? Effect.void : Effect.asVoid(Effect.forkScoped(Effect.andThen(Effect.sleep(Duration.millis(700)), PubSub.publish(own, e)))); })));
        const recorder = yield* record({ generation: { ended: b.ended, call: b.call, events: PubSub.subscribe(own) }, target: page.targetId, navigates, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: (o: any) => Effect.sync(() => void kept.push(o)), observed: () => Effect.void, stopped: Effect.never } });
        const startedAt = Date.now(); if (navigates) { yield* page.evaluate(`location.href = "/second"; 1`); yield* page.until(`location.pathname === "/second" && document.readyState === "complete"`); }
        if (next) version += 1; yield* page.evaluate(issue(token, act)); yield* Effect.sleep(Duration.millis(400));
        const { targetInfos }: any = yield* b.call("Target.getTargets", { filter: [{ type: "service_worker" }] }); list = targetInfos.filter((t: any) => t.url.startsWith(origin)).length; ends = seen.length;
        return yield* recorder.end({ startedAt, listeners: [] }); }));
      const clear = JSON.stringify(kept).includes(token); const isUsed = used.has(token);
      console.log(`${clear && isUsed && receipt.closed !== "lost" ? "LEAK " : "OK   "} ${name} | site ${used.get(token) ?? "never"} | an event named the request ${named} | ${receipt.closed} ${receipt.unheard} | clear ${clear} | listed ${list} | ${seen.slice(0, ends).join(", ")}`);
      yield* Effect.ignore(page.evaluate(`navigator.serviceWorker.getRegistrations().then((all) => Promise.all(all.map((r) => r.unregister()))).then(() => 1)`)); yield* Effect.ignore(b.call("Target.closeTarget", { targetId: page.targetId }, undefined, Duration.seconds(1))); } }
})); process.exit(0);
PROBE
e=0
for v in address body; do timeout 600 $X bun $RUNNER_TEMP/p/worker-store.ts $v 9 || e=1; done
timeout 300 $X bun $RUNNER_TEMP/p/worker-store.ts address 2 drop | grep SUM || e=1
cat > "$RUNNER_TEMP/faults.py" <<"PROBE"
import subprocess, pathlib, re, sys, os
T=os.getcwd()
B='packages/browser/authoring/'
P,R,S,L,X='proofs.ts','recorder.ts','scope.ts','reported.ts','tabs.ts'
C,O,G,M='compared.ts','posted.ts','letters.ts','marks.ts'
F={
 'a click that leaves the page keeps its bodies':(S,'    if (!successor) return close();\n','    if (!successor) return undefined;\n'),
 'a worker of the page before is held':(S,'    workers.clear();\n',''),
 'a session without a proof of its start counts as heard':(P,'!proof.hasStarted || !proof.hasEnded','!proof.hasEnded'),
 'a session that is silent at the end counts as heard':(P,'!proof.hasStarted || !proof.hasEnded','!proof.hasStarted'),
 'a session that left counts as heard':(P,' || proof.hasLeft || !isStill',' || !isStill'),
 'the last document is not compared':(P,' || !isStillThere(proof)',''),
 'a first answer after the start counts':(P,' || (hasBegun && !proof.wasPaused)',''),
 'a second document of a new frame is not counted':(P,'      proof.goesOn = false;\n',''),
 'a navigation that nobody ordered is not counted':(P,'if (!proof.goesOn) proof.hasLeft = true;','if (!proof.goesOn) proof.known = next.loaderId;'),
 'a frame of the page before counts':(P,'      else proof.isOfPageBefore = true;\n',''),
 'a navigation forgives a session that was never heard':(P,'if (proof.hasLeft && proof.hasStarted) proofs','if (proof.hasLeft) proofs'),
 'a navigation forgives an earlier tab':(P,'session === page || proof.isApart','session === page'),
 'a navigation forgives what is below an earlier tab':(P,'isApart: isApart || proofs.get(parent ?? "")?.isApart === true','isApart'),
 'a refusal at the start counts as a start':(P,'{ hasStarted: false, hasLeft: true }','{ hasStarted: true }'),
 'a worker that ran at its report may end':(P,' && proof.wasPaused && proof.hasStarted) proof.hasEnded',' && proof.hasStarted) proof.hasEnded'),
 'a worker that was never heard may end':(P,' && proof.wasPaused && proof.hasStarted) proof.hasEnded = true',' && proof.wasPaused) Object.assign(proof, { hasStarted: true, hasEnded: true })'),
 'a worker that crashed may end':(P,'isEnd && proof.frame','proof.frame'),
 'a frame may end':(P,'isEnd && proof.frame === undefined && ','isEnd && '),
 'what Chrome lists is not compared':(R,'missing = proofs.missing() + (Option.isSome(listed) ? ','missing = proofs.missing() + (Option.isSome(listed) ? 0 * '),
 'a list that never comes is no loss':(R,'counts: tabs.knows }) : 1)','counts: tabs.knows }) : 0)'),
 'a list that nobody can read is no loss':(L,'if (listed === undefined) return 1;','if (listed === undefined) return 0;'),
 'a tab that is counted already counts twice':(L,' || counts(targetId)',''),
 'a frame of another page in the list counts':(L,'      if (!isOwn(type, url, above)) continue;\n',''),
 'a shared worker in the list is not counted':(L,'type === "shared_worker" || Object','Object'),
 'a frame that ran before and is reported late is not counted':(R,'(other.wasPaused ? !answered.has(event.sessionId ?? "") : !proofs.isOfPageBefore(other.target))','other.wasPaused && !answered.has(event.sessionId ?? "")'),
 'a page rendered before anybody opens it is not counted':(P,' + prerendered.size',''),
 'a prerendered page counts for each of its states':(P,'({ pipelineId }) => prerendered.add(pipelineId)','({ pipelineId, status }) => prerendered.add(pipelineId + status)'),
 'a prerendered page of another tab counts':(P,'"Preload.prerenderStatusUpdated" && proofs.has(event.sessionId ?? "")','"Preload.prerenderStatusUpdated"'),
 'the running prerendered pages are not asked for':(R,'    yield* prerenders(session);\n',''),
 'a navigation forgives a service worker':(S,'isApart: targetInfo.type === "service_worker"','isApart: false'),
 'a service worker in the list is not counted':(L,'return origin !== undefined && origins.has(origin);','return false;'),
 'the service worker of an extension counts':(L,'web.test(url) ? URL.parse(url)?.origin : undefined','URL.parse(url)?.origin'),
 'the start does not wait for the sessions':(R,'proofs.awaits()','false'),
 'the page before a navigation keeps its bodies':(R,'observe === undefined || isBefore(hop)','observe === undefined'),
 'a silent session is waited for twice':(R,'silent.has(of) ? Duration.zero : lastAnswer','lastAnswer'),
 'a closed recording that keeps its content':(R,'missed > 0 ? undefined : yield* established','yield* established'),
 'a tab that the page opens is not counted':(X,'if (hasBegun && isOpened(info.targetId)) created += 1;',''),
 'a tab that the page asks for is not counted':(X,'asked += 1;','asked += 0;'),
 'a tab without an opener is not counted':(X,' || (event.method === "Page.frameRequestedNavigation" && Option.isSome(Requested(event.params)))',''),
 'a tab of another page counts':(X,'opener !== undefined && (opener === page || isOpened(opener))','opener !== undefined'),
 'a new shared worker is not counted':(X,'if (hasBegun) started += 1;',''),
 'a running shared worker is not heard':(X,'...[...shared].map((targetId) => ({ targetId, isTab: false }))',''),
 'a body that Chrome does not hand over is no loss':(R,'missing + posted.missing() + tabs','missing + tabs'),
 'a body is not asked for':(R,'const read = scope.hears(event) ? posted.see(event) : undefined;','const read = undefined;'),
 'a body in Base64 is not decoded':(O,'base64Encoded ? Buffer.from(postData, "base64").toString() : postData','postData'),
 'an answer that nobody can read is no loss':(O,'        Effect.flatMap(Answer),\n','        Effect.flatMap((answer) => Effect.orElseSucceed(Answer(answer), () => ({ postData: "" }))),\n'),
 'the body of a form is asked for once':(O,'isDocument && _tag === "Refused"','false'),
 'the address of a download is not learnt':(C,'      case "Page.downloadWillBegin":\n',''),
 'a socket message in bytes is not read':(C,'Schema.Literals([1, 2])','Schema.Literals([1])'),
 'the bytes of a socket message stay encoded':(C,'opcode === 2 ? Buffer.from(payloadData, "base64").toString() : payloadData','payloadData'),
 'a basic scheme is not opened':(C,'if (!/^basic\\s/iu.test(value)) continue;','continue;'),
 'the user of a basic scheme is not learnt':(C,'[pair.slice(0, Math.max(at, 0)), pair.slice(at + 1)]','[pair.slice(at + 1)]'),
 'the worker of the page before counts again':(P,'if (proof.target !== undefined) targetsBefore.add(proof.target);',''),
 'each running worker counts as one of the page before':(P,'isOfPageBefore: (target) => targetsBefore.has(target)','isOfPageBefore: () => targetsBefore.size > 0'),
 'random letters stay':(M,'isScattered(run.replace(/\\d+/gu, "")) || ',''),
 'random letters without a digit stay':(M,' || isScattered(run))) return [];',')) return [];'),
 'letters that turn between large and small stay':(G,'run.length < lettersPerTurn * turnsIn(run) || ',''),
 'pairs of letters are not looked at':(G,' || usualIn(run) < usual',''),
 'a change to a capital letter counts as an unusual pair':(G,'if (/[a-z]/u.test(first) && /[A-Z]/u.test(second)) continue;',''),
}
bad=0
part,of=map(int,(sys.argv[1] if len(sys.argv)>1 else '1/1').split('/'))
for k,(n,(f,a,b)) in enumerate(F.items()):
    if k%of!=part-1: continue
    p=pathlib.Path(T,B,f); s=p.read_text()
    if s.count(a)!=1: print('ODD',n,s.count(a),flush=True); bad+=1; continue
    if '--check' in sys.argv: continue
    try:
        p.write_text(s.replace(a,b))
        o=subprocess.run(['bun','test','--timeout','4000','./packages/browser/authoring/recorder.test.ts','./packages/browser/authoring/letters.test.ts','./packages/browser/authoring/marks.test.ts'],cwd=T,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,stdin=subprocess.DEVNULL).stdout
    finally: p.write_text(s)
    x=re.findall(r'^\(fail\) (.*?) \[',o,re.M)
    bad+=not x
    print('RED  ' if x else 'GREEN',n,'|',len(x),'|',(x or [''])[0][-120:],flush=True)
sys.exit(bad>0)
PROBE
python3 -I "$RUNNER_TEMP/faults.py" || e=1
exit $e
