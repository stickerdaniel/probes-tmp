// usage: body [rounds] [case,...]   MODE=heard|recorder|default|durable sets the buffers of the session that observes
import { chrome, effect, listener } from "./kit.ts";
import { raw, type Step } from "./raw.ts";
const { Effect, PubSub } = effect;
const [rounds, picked] = [Number(process.argv[2] ?? 1), process.argv[3]?.split(",")];
const lateAt = 3000, askAt = 2500, watchFor = 12_000;
const kib = 1024;
const text = (size: number) => new Uint8Array(size).fill(97);
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const stream = (parts: () => AsyncGenerator<Uint8Array>, headers: Record<string, string> = {}) => new Response(parts() as any, { headers: { "content-type": "text/plain", ...headers } });
const whole = (size: number) => () => new Response(text(size), { headers: { "content-type": "text/plain" } });
const chunked = (size: number) => () => stream(async function* () { yield text(size); });
const [held, read, late, dropped] = [`globalThis.kept = await fetch("/data");`, `await (await fetch("/data")).text();`, `const r = globalThis.kept = await fetch("/data"); setTimeout(() => r.text(), ${lateAt});`, `await fetch("/data"); setTimeout(() => {}, 0);`];
const noStore = (size: number) => () => new Response(text(size), { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
const random = Array.from({ length: 64 * kib }, (_, i) => "abcdefghijklmnop"[(i * 7919 + (i >> 5) * 31) % 16]).join("");
const zipped = () => new Response(Bun.gzipSync(random), { headers: { "content-type": "text/plain", "content-encoding": "gzip", "cache-control": "no-store" } });
type Case = { raw?: { headers: ReadonlyArray<string>; steps: ReadonlyArray<Step> }; answer: () => Response | Promise<Response>; page: string; group: string };
const cases: Record<string, Case> = {
  "read at once, 2 KiB": { group: "control", answer: whole(2 * kib), page: read },
  "cancelled by the page, 2 KiB": { group: "control", answer: whole(2 * kib), page: `await (await fetch("/data")).body.cancel();` },
  "unread, empty with length 0": { group: "unread", answer: () => new Response("", { headers: { "content-type": "text/plain" } }), page: held },
  "unread, 2 KiB": { group: "unread", answer: whole(2 * kib), page: held },
  "unread, 2 KiB chunked": { group: "unread", answer: chunked(2 * kib), page: held },
  "unread, 256 KiB": { group: "unread", answer: whole(256 * kib), page: held },
  "unread, 8 MiB": { group: "unread", answer: whole(8192 * kib), page: held },
  "unread and dropped, 2 KiB, collected at 1 s": { group: "dropped", answer: whole(2 * kib), page: dropped },
  "unread and dropped, 8 MiB, collected at 1 s": { group: "dropped", answer: whole(8192 * kib), page: dropped },
  "read after 3 s, 2 KiB": { group: "late", answer: whole(2 * kib), page: late },
  "read after 3 s, 256 KiB": { group: "late", answer: whole(256 * kib), page: late },
  "read after 3 s, 8 MiB": { group: "late", answer: whole(8192 * kib), page: late },
  "long poll, headers after 10 s": { group: "slow", answer: async () => { await pause(10_000); return whole(2 * kib)(); }, page: read },
  "headers, then 10 s of thinking": { group: "slow", answer: whole(0), raw: { headers: [], steps: [10_000, text(2 * kib)] }, page: read },
  "headers with length 2 KiB, then 10 s": { group: "slow", answer: whole(0), raw: { headers: ["Content-Length: 2048"], steps: [10_000, text(2 * kib)] }, page: read },
  "first 1 KiB, then 10 s of thinking": { group: "slow", answer: () => stream(async function* () { yield text(kib); await pause(10_000); yield text(kib); }), page: read },
  "4 MiB on a slow line, 10 s": { group: "slow", answer: () => stream(async function* () { for (let i = 0; i < 50; i++) { yield text((4096 * kib) / 50); await pause(200); } }), page: read },
  "server-sent events, EventSource": { group: "slow", answer: () => stream(async function* () { for (let i = 0; i < 11; i++) { yield new TextEncoder().encode(`data: ${i}\n\n`); await pause(1000); } }, { "content-type": "text/event-stream" }), page: `globalThis.kept = new EventSource("/data"); kept.onerror = () => kept.close();` },
  "server-sent events, read by fetch": { group: "slow", answer: () => stream(async function* () { for (let i = 0; i < 11; i++) { yield new TextEncoder().encode(`data: ${i}\n\n`); await pause(1000); } }, { "content-type": "text/event-stream" }), page: read },
  "unread, 2 KiB, answer no-store": { group: "unread", answer: noStore(2 * kib), page: held },
  "unread, 256 KiB, answer no-store": { group: "unread", answer: noStore(256 * kib), page: held },
  "unread, 8 MiB, answer no-store": { group: "unread", answer: noStore(8192 * kib), page: held },
  "unread and dropped, 2 KiB, answer no-store, collected at 1 s": { group: "dropped", answer: noStore(2 * kib), page: dropped },
  "read at once, 2 KiB, answer no-store": { group: "control", answer: noStore(2 * kib), page: read },
  "read after 3 s, 2 KiB, answer no-store": { group: "late", answer: noStore(2 * kib), page: late },
  "read after 3 s, 256 KiB, answer no-store": { group: "late", answer: noStore(256 * kib), page: late },
  "read after 3 s, 8 MiB, answer no-store": { group: "late", answer: noStore(8192 * kib), page: late },
  "headers no-store with length 2 KiB, then 10 s": { group: "slow", answer: whole(0), raw: { headers: ["Content-Length: 2048", "Cache-Control: no-store"], steps: [10_000, text(2 * kib)] }, page: read },
  "unread, 2 KiB, request cache no-store": { group: "unread", answer: whole(2 * kib), page: `globalThis.kept = await fetch("/data", { cache: "no-store" });` },
  "unread, 2 KiB, POST": { group: "unread", answer: whole(2 * kib), page: `globalThis.kept = await fetch("/data", { method: "POST", body: "x" });` },
  "unread, 2 KiB, in a worker": { group: "unread", answer: whole(2 * kib), page: `globalThis.w = new Worker(URL.createObjectURL(new Blob(["fetch('" + location.origin + "/data').then((r) => { globalThis.kept = r; })"])));` },
  "copy read, original unread, 8 MiB": { group: "unread", answer: whole(8192 * kib), page: `const r = globalThis.kept = await fetch("/data"); await r.clone().text();` },
  "one chunk read, rest unread, 8 MiB": { group: "unread", answer: whole(8192 * kib), page: `const r = globalThis.kept = (await fetch("/data")).body.getReader(); await r.read();` },
  "body stream taken, unread, 2 KiB": { group: "unread", answer: whole(2 * kib), page: `globalThis.kept = (await fetch("/data")).body.getReader();` },
  "unread, 2 KiB chunked, answer no-store": { group: "unread", answer: () => stream(async function* () { yield text(2 * kib); }, { "cache-control": "no-store" }), page: held },
  "unread, 64 KiB as gzip, answer no-store": { group: "unread", answer: zipped, page: held },
  "read at once, 64 KiB as gzip, answer no-store": { group: "control", answer: zipped, page: read },
  "no-store, 1 of 2 KiB, then 10 s": { group: "slow", answer: whole(0), raw: { headers: ["Content-Length: 2048", "Cache-Control: no-store"], steps: [text(kib), 10_000, text(kib)] }, page: read },
  "no-store, 1 of 2 KiB, then 10 s, unread": { group: "slow", answer: whole(0), raw: { headers: ["Content-Length: 2048", "Cache-Control: no-store"], steps: [text(kib), 10_000, text(kib)] }, page: held },
  "4 MiB with length on a slow line, 10 s": { group: "slow", answer: whole(0), raw: { headers: ["Content-Length: 4194304", "Cache-Control: no-store"], steps: Array.from({ length: 64 }, () => [text(64 * kib), 155]).flat() }, page: read },
  "unread, 160 MiB": { group: "unread", answer: () => stream(async function* () { for (let i = 0; i < 160; i++) yield text(1024 * kib); }), page: held },
};
const line = (what: object) => console.log(`B|${JSON.stringify(what)}`);
const mode = process.env.MODE ?? "heard";
const buffers: Record<string, object> = {
  heard: { maxTotalBufferSize: 0, maxResourceBufferSize: 0, maxPostDataSize: 1 },
  recorder: { maxPostDataSize: 1 << 20, maxResourceBufferSize: 2 << 20, maxTotalBufferSize: 32 << 20 },
  default: {},
  durable: { enableDurableMessages: true, maxTotalBufferSize: 64 << 20, maxResourceBufferSize: 16 << 20 },
};

const probed = (browser: any, name: string, { answer, raw: spoken, page: act, group }: Case, round: number) => Effect.gen(function* () {
  const html = `<!doctype html><title>Own</title><button id="go">Go</button><script>document.querySelector("#go").onclick = async () => { ${act} };</script>`;
  const server = spoken !== undefined ? raw(html, spoken.headers, spoken.steps) : (() => { const own = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 60, fetch: (request) => new URL(request.url).pathname === "/data" ? answer() : new Response(html, { headers: { "content-type": "text/html" } }) }); return { port: own.port, stop: () => own.stop(true) }; })();
  yield* Effect.addFinalizer(() => Effect.sync(() => server.stop()));
  const origin = `http://127.0.0.1:${server.port}`;
  const tab = yield* chrome.tabOpened(browser, origin);
  yield* tab.evaluate(`fetch("/favicon.ico").then((r) => r.text()).then(() => 1)`);
  const { frameTree } = yield* browser.call("Page.getFrameTree", {}, tab.sessionId);
  const listens = yield* listener.makeListener({ generation: browser, current: Effect.succeed(effect.Option.some(browser)), target: tab.targetId, origin }, () => Effect.void);
  const watch = yield* listens.watch({ loader: frameTree.frame.loaderId });
  yield* browser.call("Network.enable", buffers[mode], tab.sessionId);
  yield* Effect.sleep(700);
  const events = yield* browser.events;
  const seen: Array<any> = [];
  const workers = new Set<string>();
  yield* Effect.forkScoped(Effect.forever(Effect.map(PubSub.take(events), (event: any) => { if ((event.sessionId === tab.sessionId || workers.has(event.sessionId)) && event.method.startsWith("Network.")) seen.push({ at: performance.now(), ...event });
    if (event.method === "Target.attachedToTarget" && event.sessionId === tab.sessionId) { workers.add(event.params.sessionId); return Effect.runFork(Effect.ignore(Effect.andThen(browser.call("Network.enable", buffers[mode], event.params.sessionId), browser.call("Runtime.runIfWaitingForDebugger", {}, event.params.sessionId)))); } })));
  if (name.includes("worker")) yield* browser.call("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, tab.sessionId);
  const since = performance.now();
  let settles: any;
  yield* Effect.forkScoped(Effect.map(Effect.andThen(Effect.sleep(20), watch.settled(5000)), (look: any) => { settles = { settled: look.settled, after: Math.round(performance.now() - since) }; }));
  yield* browser.call("Runtime.evaluate", { expression: `document.querySelector("#go").click()`, userGesture: true }, tab.sessionId);
  if (group === "dropped") { yield* Effect.sleep(1000); yield* browser.call("HeapProfiler.collectGarbage", {}, tab.sessionId); }
  yield* Effect.sleep(Math.max(0, askAt - (performance.now() - since)));
  const id = seen.find(({ method, params }) => method === "Network.requestWillBeSent" && params.request.url.endsWith("/data"))?.params.requestId;
  const body = yield* Effect.match(browser.call("Network.getResponseBody", { requestId: id }, tab.sessionId), { onFailure: (failure: any) => failure.detail ?? failure._tag, onSuccess: ({ body, base64Encoded }: any) => `${base64Encoded ? atob(body).length : body.length} bytes` });
  const entry = yield* tab.evaluate(`performance.getEntriesByType("resource").filter((e) => e.name.endsWith("/data")).length`);
  yield* Effect.sleep(watchFor - (performance.now() - since));
  const own = seen.filter(({ params }) => params.requestId === id);
  const begun = own.find(({ method }) => method === "Network.requestWillBeSent").at;
  const told: Array<any> = [];
  for (const { method, params, at } of own) {
    const [what, ms] = [method.slice(8), Math.round(at - begun)];
    const before = told.at(-1);
    if (what === "dataReceived" && before?.what === what) { before.times += 1; before.bytes += params.dataLength; before.wire += params.encodedDataLength; before.until = ms; }
    else told.push({ what, ms, ...(what === "dataReceived" ? { times: 1, bytes: params.dataLength, wire: params.encodedDataLength, until: ms } : {}), ...(what === "loadingFailed" ? { why: params.errorText, canceled: params.canceled } : {}), ...(what === "loadingFinished" ? { encoded: params.encodedDataLength } : {}), ...(what === "responseReceived" ? { type: params.type, encoded: params.response.encodedDataLength } : {}) });
  }
  const declared = Number(Object.entries(own.find(({ method }) => method === "Network.responseReceived")?.params.response.headers ?? {}).find(([key]) => key.toLowerCase() === "content-length")?.[1] ?? -1);
  const bytesEarly = own.filter(({ method, at }) => method === "Network.dataReceived" && at - begun < askAt).reduce((sum, { params }) => sum + params.dataLength, 0);
  let [bytes, wire, complete, completeWire]: [number, number, number | null, number | null] = [0, 0, null, null];
  for (const { method, params, at } of own) if (method === "Network.dataReceived") {
    bytes += params.dataLength; wire += params.encodedDataLength;
    if (bytes === declared) complete ??= Math.round(at - begun);
    if (wire === declared) completeWire ??= Math.round(at - begun);
  }
  const early = own.filter(({ at }) => at - begun < askAt).map(({ method, params }) => `${method.slice(8)}${params.dataLength === undefined ? "" : `:${params.dataLength}`}`).join(" ");
  line({ system: process.platform, mode, round, name, group, product: settles ?? "never", body, entry, declared, bytesEarly, complete, completeWire, early: early.length > 300 ? `${early.slice(0, 300)}…` : early, events: told });
  yield* Effect.ignore(browser.call("Target.closeTarget", { targetId: tab.targetId }));
}).pipe(Effect.scoped, Effect.catchCause((cause: any) => Effect.sync(() => line({ system: process.platform, round, name, failed: effect.Cause.pretty(cause).slice(0, 400) }))));

await chrome.run(Effect.gen(function* () {
  const browser = yield* chrome.started(yield* chrome.data);
  console.log(`# ${process.platform} ${process.arch}, ${browser.version.product}, buffers ${mode}`);
  const names = Object.keys(cases).filter((_, i) => picked === undefined || picked.includes(String(i)));
  for (let round = 1; round <= rounds; round++) yield* Effect.forEach(names, (name: string) => probed(browser, name, cases[name]!, round), { concurrency: Number(process.env.AT ?? 9), discard: true });
}));
process.exit(0);
