import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const T = process.env["TREE"]!;
const { Effect, Duration, PubSub }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, data, started, opened }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const sleep = (ms: number) => Effect.sleep(Duration.millis(ms));
const page = `<h1>Shop</h1><iframe name="out"></iframe><form id="f" method="post" enctype="multipart/form-data" target="out" action="/form"><input name="note" value="hello there"><input type="file" name="doc" multiple></form>`;
const seenAt: string[] = [];
const site = Bun.serve({ port: 0, hostname: "127.0.0.1", maxRequestBodySize: 128e6, async fetch(request) { const body = await request.arrayBuffer(); if (request.method === "POST") seenAt.push(`${new URL(request.url).pathname} ${body.byteLength}`); return new Response(page, { headers: { "content-type": "text/html" } }); } });
const file = (name: string, type: string, size: number) => `new File([new Uint8Array(${size}).fill(200)], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} })`;
const folder = mkdtempSync(join(tmpdir(), "disk-probe-"));
const paths = ([["a b.png", 1000], ["zwei.pdf", 70000], ["large.bin", 20_000_000]] as const).map(([name, size]) => { const at = join(folder, name); writeFileSync(at, new Uint8Array(size).fill(200)); return at; });
const words = join(folder, "words.txt"); writeFileSync(words, "some words in a file"); paths.push(words);
const chosen = `const [png, pdf, large, words] = document.querySelector("[type=file]").files;`;
const steps: Record<string, string> = {
  fetchForm: `(() => { ${chosen} const d = new FormData(); d.append("note", "hello there"); d.append("doc", png); d.append("other", pdf); d.append("end", "last"); return fetch("/fetch-form", { method: "POST", body: d }).then((r) => r.status); })()`,
  fetchLarge: `(() => { ${chosen} const d = new FormData(); d.append("note", "hello there"); d.append("doc", large); return fetch("/fetch-large", { method: "POST", body: d }).then((r) => r.status); })()`,
  mixed: `(() => { ${chosen} const d = new FormData(); d.append("doc", png); d.append("made", ${file("m.png", "image/png", 500)}); d.append("none", ${file("empty.txt", "text/plain", 0)}); return fetch("/mixed", { method: "POST", body: d }).then((r) => r.status); })()`,
  raw: `(() => { ${chosen} return fetch("/raw", { method: "PUT", body: png }).then((r) => r.status); })()`,
  rawText: `(() => { ${chosen} return fetch("/raw-text", { method: "PUT", body: words }).then((r) => r.status); })()`,
  slice: `(() => { ${chosen} return fetch("/slice", { method: "PUT", body: large.slice(0, 5000) }).then((r) => r.status); })()`,
  xhr: `(() => { ${chosen} const d = new FormData(); d.append("note", "x"); d.append("doc", pdf); return new Promise((done) => { const x = new XMLHttpRequest(); x.open("POST", "/xhr"); x.onload = () => done(x.status); x.send(d); }); })()`,
  form: `(() => { document.querySelector("#f").submit(); return new Promise((r) => setTimeout(r, 900)); })()`,
};
await run(Effect.scoped(Effect.gen(function* () {
  const browser = yield* started(yield* data);
  const tab = yield* opened(browser, site.url.origin);
  const { sessionId } = (yield* browser.call("Target.attachToTarget", { targetId: tab.targetId, flatten: true })) as any;
  const events = yield* browser.events;
  yield* browser.call("Network.enable", { maxPostDataSize: 2 * 1024 * 1024 }, sessionId);
  yield* Effect.forkScoped(Effect.forever(Effect.gen(function* () {
    const { sessionId: of, method, params } = (yield* PubSub.take(events)) as any;
    if (of !== sessionId) return;
    if (method === "Network.requestWillBeSentExtraInfo" && /post|put/iu.test(params.headers[":method"] ?? "POST")) { const own = Object.fromEntries(Object.entries(params.headers).filter(([name]) => /^content-(length|type)$/iu.test(name))); if (Object.keys(own).length) console.log("  wire", params.requestId, JSON.stringify(own)); }
    if (method !== "Network.requestWillBeSent" || params.request.method === "GET") return;
    const { url, postData, postDataEntries, hasPostData, headers } = params.request;
    console.log(new URL(url).pathname, params.requestId, JSON.stringify({ hasPostData, postData: postData?.length, entries: postDataEntries?.map((one: any) => one.bytes === undefined ? Object.keys(one) : Buffer.from(one.bytes, "base64").length), type: headers["Content-Type"] ?? headers["content-type"], length: headers["Content-Length"] }));
    for (const wait of [0, 400]) yield* Effect.forkDetach(Effect.gen(function* () {
      yield* sleep(wait);
      const answer: any = yield* Effect.match(browser.call("Network.getRequestPostData", { requestId: params.requestId }, sessionId), { onFailure: (failure: any) => String(failure.detail ?? failure._tag), onSuccess: (value: any) => value });
      const text = typeof answer === "string" ? answer : answer.base64Encoded ? Buffer.from(answer.postData, "base64").toString("latin1") : answer.postData;
      console.log("  asked", wait, new URL(url).pathname, answer.base64Encoded, text.length, JSON.stringify(text.slice(0, 900)));
    }));
  })));
  const { root }: any = yield* browser.call("DOM.getDocument", {}, sessionId);
  const { nodeId }: any = yield* browser.call("DOM.querySelector", { nodeId: root.nodeId, selector: "[type=file]" }, sessionId);
  yield* browser.call("DOM.setFileInputFiles", { nodeId, files: paths }, sessionId);
  for (const [name, script] of Object.entries(steps)) { console.log(`== ${name}`); console.log("  page", JSON.stringify(yield* tab.evaluate(script))); yield* sleep(700); }
})));
console.log(seenAt.join("\n"));
await site.stop(true);
rmSync(folder, { recursive: true });
process.exit(0);
