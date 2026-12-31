sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
export TREE="$PWD"
mkdir -p "$RUNNER_TEMP/q/picture-probe"
cat > "$RUNNER_TEMP/q/picture-probe/lib.ts" <<"PROBE"
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { mkdtempSync } from "node:fs";
import { known, namedField, namedToken, redactOnly, structure } from "./compare.ts";

export const start = async (extra: string[] = [], prefs?: object) => {
  const dir = mkdtempSync("/tmp/p-");
  if (prefs) { await Bun.write(`${dir}/Default/Preferences`, JSON.stringify(prefs)); }
  const chrome = Bun.spawn(["/opt/google/chrome/chrome", `--user-data-dir=${dir}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--host-resolver-rules=MAP * 127.0.0.1", "--window-size=1280,1000", ...extra, "about:blank"], { stderr: "pipe", stdout: "ignore" });
  let url = ""; { const r = chrome.stderr.getReader(); let t = ""; while (!url) { const { value, done } = await r.read(); if (done) throw new Error(t); t += new TextDecoder().decode(value); url = /ws:\/\/\S+/.exec(t)?.[0] ?? ""; } (async () => { while (!(await r.read()).done); })(); }
  const ws = new WebSocket(url); await new Promise((r) => (ws.onopen = r));
  let n = 0; const wait = new Map<number, (v: any) => void>(); const listeners = new Set<(d: any) => void>();
  ws.onclose = (e) => { for (const w of wait.values()) w({ error: { message: `closed ${e.code} ${e.reason}` } }); wait.clear(); };
  ws.onmessage = (m) => { const s = String(m.data); const d = JSON.parse(s); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); w?.(d.error ? { error: d.error } : Object.assign(d.result, { frameSize: Buffer.byteLength(s) })); } else for (const l of listeners) l(d); };
  const raw = (method: string, params: object = {}, sessionId?: string) => new Promise<any>((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const tab = async () => {
    const { targetId } = await raw("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await raw("Target.attachToTarget", { targetId, flatten: true });
    const call = (method: string, params: object = {}) => raw(method, params, sessionId);
    await call("Page.enable");
    const ev = async (expression: string) => { const a = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return a.exceptionDetails ? { failed: a.exceptionDetails.exception?.description ?? a.exceptionDetails.text } : a.result?.value; };
    const go = async (address: string, rest = 250) => {
      const loaded = new Promise<void>((r) => { const l = (d: any) => { if (d.sessionId === sessionId && d.method === "Page.loadEventFired") { listeners.delete(l); r(); } }; listeners.add(l); setTimeout(() => { listeners.delete(l); r(); }, 15000); });
      await call("Page.navigate", { url: address }); await loaded; await Bun.sleep(rest);
    };
    return { call, ev, go, targetId, sessionId, close: () => raw("Target.closeTarget", { targetId }) };
  };
  return { raw, tab, stop: () => { chrome.kill(); }, version: (await raw("Browser.getVersion")).product as string };
};
export type Tab = Awaited<ReturnType<Awaited<ReturnType<typeof start>>["tab"]>>;

export const decode = (b64: string) => {
  const p = Buffer.from(b64, "base64"); const w = p.readUInt32BE(16), h = p.readUInt32BE(20), bpp = p[25] === 6 ? 4 : 3; const parts = [];
  for (let o = 8; o < p.length; ) { const l = p.readUInt32BE(o); if (p.toString("latin1", o + 4, o + 8) === "IDAT") parts.push(p.subarray(o + 8, o + 8 + l)); o += l + 12; }
  const f = inflateSync(Buffer.concat(parts)), st = w * bpp, out = Buffer.alloc(st * h);
  for (let y = 0; y < h; y++) { const s = y * (st + 1), k = f[s]!, d = y * st, u = d - st; for (let i = 0; i < st; i++) { const l = i >= bpp ? out[d + i - bpp]! : 0, t = y ? out[u + i]! : 0, c = y && i >= bpp ? out[u + i - bpp]! : 0; let q = 0; if (k === 1) q = l; else if (k === 2) q = t; else if (k === 3) q = (l + t) >> 1; else if (k === 4) { const e = l + t - c, a = Math.abs(e - l), b = Math.abs(e - t), g = Math.abs(e - c); q = a <= b && a <= g ? l : b <= g ? t : c; } out[d + i] = f[s + 1 + i]! + q; } }
  return { w, h, bpp, out, type: p[25]!, depth: p[24]! };
};
export type Picture = ReturnType<typeof decode>;
export const encode = ({ w, h, bpp, out }: Picture) => {
  const st = w * bpp, flat = Buffer.alloc((st + 1) * h); for (let y = 0; y < h; y++) out.copy(flat, y * (st + 1) + 1, y * st, (y + 1) * st);
  const chunk = (t: string, b: Buffer) => { const o = Buffer.alloc(b.length + 12); o.writeUInt32BE(b.length, 0); o.write(t, 4, "latin1"); b.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + b.length)), 8 + b.length); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = bpp === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(flat, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
};

export const styles = ["text-shadow", "-webkit-text-stroke-width", "filter", "-webkit-box-reflect", "background-image", "border-image-source", "mask-image", "list-style-image", "content", "backdrop-filter", "background-size", "background-repeat", "view-transition-name", "opacity", "visibility"] as const;
export const take = (tab: Tab) => tab.call("DOMSnapshot.captureSnapshot", { computedStyles: [...styles], includePaintOrder: false, includeDOMRects: false });

export interface Region { x: number; y: number; w: number; h: number; why: string; hint?: string; node?: number }
export interface Reading { regions: Region[]; refuse?: string; matches: string[]; unplaced: string[] }
export interface Rules { catches: "redact" | "structure"; plus?: boolean; unit?: number }

const pictures = new Set(["IMG", "CANVAS", "VIDEO", "OBJECT", "EMBED"]);
export const read = (snap: any, view: { w: number; h: number }, { catches, plus = false, unit = 1 }: Rules = { catches: "redact" }): Reading => {
  const str: string[] = snap.strings, docs: any[] = snap.documents;
  const hits = (t: string) => t.trim() !== "" && (catches === "redact" ? redactOnly(t) : structure(t)) !== t;
  const glass = plus && docs.some((d) => d.layout.styles.some((l: number[]) => (str[l[9]!] ?? "").includes("url(")));
  const regions: Region[] = [], matches: string[] = [], unplaced: string[] = []; let refuse: string | undefined;
  const owner = new Map<number, { doc: number; node: number }>();
  docs.forEach((d, k) => d.nodes.contentDocumentIndex.index.forEach((node: number, i: number) => owner.set(d.nodes.contentDocumentIndex.value[i], { doc: k, node })));
  const views = docs.map((d) => {
    const layoutOf = new Map<number, number>(); d.layout.nodeIndex.forEach((node: number, li: number) => { if (!layoutOf.has(node)) layoutOf.set(node, li); });
    const boxes = new Map<number, number[][]>(); d.textBoxes.layoutIndex.forEach((li: number, i: number) => { boxes.set(li, [...(boxes.get(li) ?? []), d.textBoxes.bounds[i]]); });
    const attrs = (node: number) => { const a = d.nodes.attributes[node] ?? []; const o: Record<string, string> = {}; for (let i = 0; i < a.length; i += 2) o[str[a[i]]!.toLowerCase()] = str[a[i + 1]] ?? ""; return o; };
    const style = (node: number) => { const li = layoutOf.get(node); if (li === undefined) return undefined; const s = d.layout.styles[li] ?? []; return Object.fromEntries(styles.map((name, i) => [name, str[s[i]] ?? ""])) as Record<(typeof styles)[number], string>; };
    const rare = (r: any) => new Map<number, string>((r?.index ?? []).map((node: number, i: number) => [node, str[r.value[i]] ?? ""]));
    return { d, layoutOf, boxes, attrs, style, input: rare(d.nodes.inputValue), area: rare(d.nodes.textValue) };
  });
  const above = (k: number, node: number, visit: (k: number, node: number) => void) => { for (let n = node; n >= 0; n = views[k]!.d.nodes.parentIndex[n] ?? -1) visit(k, n); const o = plus ? owner.get(k) : undefined; if (o) above(o.doc, o.node, visit); };
  const place = (k: number, node: number, why: string, hint?: string) => {
    let [doc, at] = [k, node]; while (doc !== 0) { const o = owner.get(doc); if (!o) return; [doc, at] = [o.doc, o.node]; }
    const v = views[0]!, li = v.layoutOf.get(at); if (li === undefined) return;
    const [x, y, w, h] = v.d.layout.bounds[li]; if (plus) { if (glass) refuse ??= "glass over the page"; above(k, node, (kk, n) => { const s = views[kk]!.style(n); if (s && s["-webkit-box-reflect"] !== "none" && s["-webkit-box-reflect"] !== "") refuse ??= "reflection at a mask"; }); }
    regions.push({ x: x - (v.d.scrollOffsetX ?? 0), y: y - (v.d.scrollOffsetY ?? 0), w, h, why: k === 0 ? why : "frame with a match", hint, node: v.d.nodes.backendNodeId[at] });
  };
  const matched = (k: number, node: number, what: string) => {
    matches.push(what);
    above(k, node, (kk, n) => { const s = views[kk]!.style(n); if (!s) return;
      if (s["text-shadow"] !== "none" && s["text-shadow"] !== "") refuse ??= "text shadow at a match";
      if (!/^(0px|)$/.test(s["-webkit-text-stroke-width"])) refuse ??= "text stroke at a match";
      if (s.filter !== "none" && s.filter !== "") refuse ??= "filter at a match";
      if (s["-webkit-box-reflect"] !== "none" && s["-webkit-box-reflect"] !== "") refuse ??= "reflection at a match"; });
    let inSvg = false; above(k, node, (kk, n) => { if (str[views[kk]!.d.nodes.nodeName[n]] === "svg") inSvg = true; });
    if (inSvg && views[k]!.d.nodes.nodeName.some((x: number) => str[x] === "use")) refuse ??= "use beside a match in SVG";
  };
  views.forEach((v, k) => {
    const { d } = v; const name = (n: number) => str[d.nodes.nodeName[n]] ?? "";
    const texts: { li: number; node: number; text: string; from: number }[] = []; let joined = "";
    d.layout.text.forEach((s: number, li: number) => { if (s < 0) return; const text = str[s] ?? ""; texts.push({ li, node: d.layout.nodeIndex[li], text, from: joined.length }); joined += text; });
    const spans = [...known(joined)];
    if (plus) { const at: number[] = []; let bare = ""; for (let i = 0; i < joined.length; i++) if (!/[\s\u200b-\u200d\u2060\u00ad\ufeff]/.test(joined[i]!)) { bare += joined[i]; at.push(i); } for (const { start, end } of known(bare)) spans.push({ start: at[start]!, end: at[end - 1]! + 1 }); }
    const written = (node: number) => { const v = d.nodes.nodeValue[node]; return v >= 0 ? str[v] ?? "" : ""; };
    for (const t of texts) {
      if (!hits(t.text) && !(plus && hits(written(t.node))) && !spans.some(({ start, end }) => start < t.from + t.text.length && end > t.from)) continue;
      const within = plus ? (v.boxes.get(t.li) ?? []).some(([x, y, w, h]) => { const [l, o] = [(x! - (d.scrollOffsetX ?? 0)) / unit, (y! - (d.scrollOffsetY ?? 0)) / unit]; return k !== 0 || (l < view.w && o < view.h && l + w! / unit > 0 && o + h! / unit > 0); }) : true;
      if (!within) continue;
      matched(k, t.node, t.text);
      if (plus) { let svg = -1; for (let n = t.node; n >= 0; n = d.nodes.parentIndex[n] ?? -1) if (name(n) === "svg") svg = n; if (svg >= 0) { if (glass) refuse ??= "glass over the page"; place(k, svg, "svg with a match"); continue; } if (glass) refuse ??= "glass over the page"; }
      const boxes = v.boxes.get(t.li); if (!boxes) { unplaced.push(t.text); refuse ??= "a match without a place"; continue; }
      if (k !== 0) place(k, t.node, "frame"); else for (const [x, y, w, h] of boxes) regions.push({ x: x! - (d.scrollOffsetX ?? 0), y: y! - (d.scrollOffsetY ?? 0), w: w!, h: h!, why: "text", hint: t.text.slice(0, 40) });
    }
    const worded = new Set<number>(); if (plus) for (const t of texts) if (t.text.trim() !== "") for (let n = t.node; n >= 0; n = d.nodes.parentIndex[n] ?? -1) worded.add(n);
    for (const [node, li] of v.layoutOf) {
      const tag = name(node).toUpperCase(), s = v.style(node)!, [, , w, h] = d.layout.bounds[li], small = w / unit <= 24 && h / unit <= 24;
      const a0 = plus ? v.attrs(node) : {};
      if (plus && !small && (tag === "IMAGE" || (tag === "SVG" && !worded.has(node) && !(() => { for (let n = d.nodes.parentIndex[node]; n >= 0; n = d.nodes.parentIndex[n]) if (name(n) === "svg") return true; return false; })()) || (tag === "INPUT" && (a0.type ?? "").toLowerCase() === "image"))) place(k, node, `picture ${tag.toLowerCase()}`);
      if (pictures.has(tag) && !small) place(k, node, `picture ${tag.toLowerCase()}`);
      if (tag === "IFRAME" || tag === "FRAME") { const i = d.nodes.contentDocumentIndex.index.indexOf(node); const inner = i < 0 ? undefined : docs[d.nodes.contentDocumentIndex.value[i]]; const same = inner && (() => { try { const a = str[inner.documentURL]!, b = str[docs[0].documentURL]!; return a.startsWith("about:") || new URL(a).origin === new URL(b).origin; } catch { return false; } })(); if (!same) place(k, node, "frame of another origin"); }
      const from = (["background-image", "border-image-source", "mask-image", "list-style-image", "content"] as const).filter((p) => s[p].includes("url("));
      if (from.length > 0 && !small) { const alone = from.length === 1 && from[0] === "background-image" && (plus ? tag === "HTML" || tag === "BODY" : w >= view.w && h >= view.h) || (plus && from.length === 1 && s["background-repeat"] === "no-repeat" && s["background-size"].split(",").every((z) => /^([\d.]+)px( [\d.]+px)?$/.test(z.trim()) && z.trim().split(" ").every((q) => parseFloat(q) <= 24)) && from[0] === "background-image"); if (!alone) place(k, node, `url in ${from[0]}`, `${tag.toLowerCase()} ${Math.round(w)}x${Math.round(h)}`); }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        const a = v.attrs(node), value = v.input.get(node) ?? v.area.get(node) ?? a.value ?? "";
        const options: string[] = []; if (tag === "SELECT") for (let n = node + 1; n < d.nodes.nodeName.length; n++) { let p = d.nodes.parentIndex[n]; while (p > node) p = d.nodes.parentIndex[p]; if (p !== node) break; if (name(n) === "#text") options.push(str[d.nodes.nodeValue[n]] ?? ""); else if (plus) options.push(v.attrs(n).label ?? ""); }
        const isMeant = plus && /(?:^|\s)(?:current-password|new-password|one-time-code|cc-number|cc-csc)(?:\s|$)/i.test(a.autocomplete ?? "");
        const isPassword = isMeant || tag === "INPUT" && (a.type ?? "").toLowerCase() === "password";
        const byName = namedField(a.name ?? "") || (plus && (namedField(a.id ?? "") || namedField((a["aria-label"] ?? "").replaceAll(" ", "")))) || (value.length >= 16 && namedToken(a.name ?? ""));
        const byValue = [value, a.placeholder ?? "", ...options].some((t) => t !== "" && (hits(t) || known(t).length > 0));
        if (byValue) matched(k, node, "field");
        if (isPassword || byName || byValue) place(k, node, isPassword ? "password field" : byName ? "field by name" : "field by value");
      }
    }
  });
  return { regions, matches, unplaced, ...(refuse ? { refuse } : {}) };
};

export const mask = (picture: Picture, regions: Region[], scale: number) => {
  const { w, h, bpp, out } = picture, hit = new Uint8Array(w * h);
  for (const r of regions) { const x0 = Math.max(0, Math.floor((r.x - 2) * scale)), x1 = Math.min(w, Math.ceil((r.x + r.w + 2) * scale)), y0 = Math.max(0, Math.floor((r.y - 2) * scale)), y1 = Math.min(h, Math.ceil((r.y + r.h + 2) * scale)); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * w + x) * bpp; out[o] = out[o + 1] = out[o + 2] = 128; hit[y * w + x] = 1; } }
  let n = 0; for (const v of hit) n += v; return n / (w * h);
};
export const red = ({ w, h, bpp, out }: Picture) => { let n = 0; for (let i = 0; i < w * h; i++) { const o = i * bpp; if (out[o]! > 225 && out[o + 1]! < 90 && out[o + 2]! < 90) n++; } return n; };
export const green = ({ w, h, bpp, out }: Picture) => { let n = 0; for (let i = 0; i < w * h; i++) { const o = i * bpp; if (out[o + 1]! > 90 && out[o + 1]! - out[o]! > 60 && out[o + 1]! - out[o + 2]! > 60) n++; } return n; };
export const same = (a: Reading, b: Reading) => { const key = (r: Reading) => JSON.stringify([r.refuse ?? "", [...r.matches].sort(), r.regions.filter((g) => g.why === "text").map(({ x, y, w, h, hint }) => [x, y, w, h, hint])]); return key(a) === key(b); };
export const load = async () => (await Bun.file("/proc/loadavg").text()).split(" ")[0]!;
export const spanned = (a: Region[], b: Region[]): Region[] => { const key = (r: Region) => `${r.node}|${r.why}`, was = new Map(a.filter((r) => r.node !== undefined).map((r) => [key(r), r])); return [...a, ...b, ...b.flatMap((r) => { const o = r.node === undefined ? undefined : was.get(key(r)); if (!o) return []; const x = Math.min(o.x, r.x), y = Math.min(o.y, r.y); return [{ ...r, x, y, w: Math.max(o.x + o.w, r.x + r.w) - x, h: Math.max(o.y + o.h, r.y + r.h) - y }]; })]; };

PROBE
mkdir -p "$RUNNER_TEMP/q/picture-probe"
cat > "$RUNNER_TEMP/q/picture-probe/compare.ts" <<"PROBE"
const tree = process.env.TREE;
if (tree === undefined) throw new Error("Set TREE to the checkout under test.");
const { Effect } = await import(Bun.resolveSync("effect", `${tree}/packages/browser`));
const core = await import(`${tree}/packages/core/redact.ts`);
const { makeRedacted } = await import(`${tree}/packages/browser/authoring/snapshot.ts`);
const { makeMarks } = await import(`${tree}/packages/browser/authoring/marks.ts`);
const { credentialNames } = await import(`${tree}/packages/browser/authoring/names.ts`);
export const S = ["q7Rk", "2mXw", "9TbL", "4vNe"].join("");
const custodian = core.memoryCustodian("account", [{ value: S, identified: true }]);
const comparison = await Effect.runPromise(core.establish(["account"], [custodian]));
const redacted = await Effect.runPromise(makeRedacted({ required: ["account"], custodians: Effect.succeed([custodian]), marks: makeMarks() }));
export const structure = (text: string): string | undefined => Effect.runSync(redacted.page(text));
export const redactOnly = (text: string): string => Effect.runSync(core.redact(text, comparison, credentialNames));
export const known = (text: string): ReadonlyArray<{ start: number; end: number }> => Effect.runSync(comparison.find(text));
export const namedField = (name: string) => name !== "" && Effect.runSync(core.redact({ [name]: "some words here and 1" }, comparison, credentialNames))[name] !== "some words here and 1";
export const namedToken = (name: string) => name !== "" && Effect.runSync(core.redact({ [name]: "aaaaaaaaaaaaaaaaaaaaaaaa" }, comparison, credentialNames))[name] !== "aaaaaaaaaaaaaaaaaaaaaaaa";
export const nodeSet = { core, Effect };

PROBE
mkdir -p "$RUNNER_TEMP/q/picture-code-probe"
cat > "$RUNNER_TEMP/q/picture-code-probe/harness.ts" <<"PROBE"
import { decode, load, start } from "../picture-probe/lib.ts";
export { decode, load, start };
export const tree = process.env["TREE"] ?? "/home/t3/Code/ownmcp.worktrees/review-picture";
const authoring = `${tree}/packages/browser/authoring`;
export const fx: any = await import(Bun.resolveSync("effect", `${tree}/packages/browser`));
export const { Effect, Option } = fx;
export const { establish, memoryCustodian } = await import(`${tree}/packages/core/redact.ts`);
export const { makeRedacted, structureOf } = await import(`${authoring}/snapshot.ts`);
export const { makeMarks } = await import(`${authoring}/marks.ts`);
export const { areasOver, readingOf } = await import(`${authoring}/areas.ts`);
export const { snapshotAsked } = await import(`${authoring}/drawn.ts`);
export const { maskedPicture } = await import(`${authoring}/pixels.ts`);
export const { bind, worldOf } = await import(`${authoring}/binding.ts`);
export const { withoutPseudo } = await import(`${authoring}/pseudo.ts`);
export const { clipOf, viewOf } = await import(`${authoring}/view.ts`);
export const S = ["q7Rk", "2mXw", "9TbL", "4vNe"].join("");
export const [A, B] = [S.slice(0, 8), S.slice(8)];
const custodian = memoryCustodian("account", [{ value: S, identified: true }]);
export const { page: structure } = await Effect.runPromise(makeRedacted({ required: ["account"], custodians: Effect.succeed([custodian]), marks: makeMarks("s") }));
export const compared = { comparison: await Effect.runPromise(establish(["account"], [custodian])), page: structure };
export const redPixels = ({ w, h, bpp, out }: any) => { let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; for (let i = 0; i < w * h; i++) { const o = i * bpp; if (out[o] - Math.max(out[o + 1], out[o + 2]) > 60) { n++; const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { n, at: n ? [x0, y0, x1, y1] : [] }; };
export interface Case { html: string; after?: string; wait?: number; bare?: boolean; path?: string }
export const wrap = (html: string) => `<!doctype html><html lang=en><meta charset=utf-8><title>probe</title><style>.r{color:red}body{font:20px sans-serif;margin:8px;color:#00f}input,textarea,select,button{font-size:20px}#control{position:fixed;right:4px;bottom:4px;background:#0a0;width:60px;height:30px}</style>${html}<div id=control></div>`;
export const session = async (cases: Record<string, Case>, flags: string[] = [], prefs?: object) => {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (asked) => {
    const { pathname } = new URL(asked.url); const head = { headers: { "content-type": "text/html; charset=utf-8" } };
    if (pathname === "/frame") return new Response(`<b style="color:red">${S}</b>`, head);
    const found = cases[pathname.slice(1)];
    return new Response(found ? (found.bare ? found.html : wrap(found.html)).replaceAll("PORT", String(server.port)) : "none", { status: found ? 200 : 404, ...head });
  } });
  const chrome = await start(flags, prefs); const tab = await chrome.tab(); const origin = `http://main.example.test:${server.port}`;
  const call = (method: string, params: object = {}, s?: string) => Effect.flatMap(Effect.promise(() => chrome.raw(method, params, s)), (answer: any) => (answer.error ? Effect.fail(answer.error) : Effect.succeed(answer)));
  const generation = { directory: "probe", call };
  const inWorld = (use: (world: any) => any) => Effect.scoped(Effect.gen(function* (): any { const bound: any = yield* bind({ generation, current: Effect.succeed(Option.some(generation)), target: tab.targetId, origin }); return yield* use(yield* worldOf(bound)); }));
  const names = (copied: any) => Effect.runPromise(Effect.map(inWorld((w) => structureOf(w, copied)), (s: any) => s.elements.map(({ role, name = "" }: any) => `${role} ${name}`))) as Promise<string[]>;
  const answers = async () => ({ metrics: await tab.call("Page.getLayoutMetrics"), snapshot: await tab.call("DOMSnapshot.captureSnapshot", snapshotAsked) });
  const read = async () => { const a = await answers(); return Effect.runPromise(Effect.result(Effect.gen(function* (): any { const r: any = yield* readingOf(a, compared); yield* inWorld((w) => withoutPseudo(w, r)); return r; }))) as Promise<any>; };
  const shoot = async (view: any) => (await tab.call("Page.captureScreenshot", { format: "png", clip: clipOf(view) })).data as string;
  const go = async (name: string) => { await tab.go(`${origin}/${name}`, 200); const c = cases[name]!; if (c.after) { const said = await tab.ev(`(async()=>{${c.after}})()`); if (said?.failed) console.log("  after failed", said.failed); await Bun.sleep(c.wait ?? 200); } };
  const hidden = async () => { const plain = await names((t: string) => Effect.succeed(t)), copies = await names(structure); return plain.flatMap((t, i) => (t !== copies[i] ? [`${t.slice(0, 70)} => ${copies[i]!.slice(0, 60)}`] : [])); };
  const look = async (name: string, save = process.env.SAVE) => {
    const first = await read(); if (first._tag === "Failure") return { verdict: `refused ${first.failure.reason ?? first.failure._tag ?? JSON.stringify(first.failure)}` };
    const data = await shoot(first.success.view); const second = await read();
    const areas = second._tag === "Failure" ? undefined : areasOver(first.success, second.success); if (!areas) return { verdict: "refused moved" };
    const made: any = await Effect.runPromise(Effect.result(maskedPicture(data, first.success.view, areas))); if (made._tag === "Failure") return { verdict: `refused ${made.failure.reason}` };
    const before = redPixels(decode(data)), after = redPixels(decode(Buffer.from(made.success.png).toString("base64")));
    if (save) { await Bun.write(`${save}/${name}-masked.png`, made.success.png); await Bun.write(`${save}/${name}-open.png`, Buffer.from(data, "base64")); }
    return { verdict: before.n === 0 ? "NOTHING DRAWN" : after.n > 0 ? `OPEN ${after.n} of ${before.n} at ${after.at}` : "masked", areas: areas.map((a: any) => `${a.reason}:${[a.x, a.y, a.width, a.height].map(Math.round)}`), view: first.success.view };
  };
  return { chrome, tab, go, read, shoot, look, hidden, names, answers, inWorld, origin, stop: () => { chrome.stop(); server.stop(true); } };
};
export const runAll = async (cases: Record<string, Case>, flags: string[] = [], prefs?: object, only = process.argv[2] ?? "") => {
  if (process.env.FLAGS) flags = process.env.FLAGS.split(" "); const s = await session(cases, flags, prefs); console.log(`# ${s.chrome.version} flags ${flags} load ${await load()} dpr ${await s.tab.ev("devicePixelRatio")}`);
  for (const name of Object.keys(cases).filter((n) => only === "" || only.split(",").includes(n))) {
    try { await s.go(name); const hides = await s.hidden(); const l: any = await s.look(name); console.log(`${name.padEnd(22)} ${l.verdict} | areas ${(l.areas ?? []).slice(0, 5).join(" ")} | structure hides ${hides.length}: ${hides.slice(0, 2).join(" ;; ")}`); } catch (e) { console.log(name, "PROBE FAILED", String(e).slice(0, 300)); }
  }
  s.stop(); process.exit(0);
};

PROBE
mkdir -p "$RUNNER_TEMP/q/picture-code-probe-4"
cat > "$RUNNER_TEMP/q/picture-code-probe-4/harness4.ts" <<"PROBE"
import { fx, session as was, Effect, Option, compared, clipOf, maskedPicture, areasOver, readingOf, snapshotAsked, decode, S, A, B, tree, structure, type Case } from "../picture-code-probe/harness.ts";
export { Effect, S, A, B, decode, compared, maskedPicture, areasOver };
const { pageOf } = await import(`${tree}/packages/browser/authoring/page.ts`);
const { bind, worldOf } = await import(`${tree}/packages/browser/authoring/binding.ts`);
const { structureOf } = await import(`${tree}/packages/browser/authoring/snapshot.ts`);
export type { Case };
export const red = ({ w, h, bpp, out }: any) => { let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; for (let i = 0; i < w * h; i++) { const o = i * bpp; if (out[o] - Math.max(out[o + 1], out[o + 2]) > 60) { n++; const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { n, at: n ? [x0, y0, x1, y1] : [] }; };
export const open2 = async (cases: Record<string, Case>, flags: string[] = [], prefs?: object) => {
  const s: any = await was(cases, flags, prefs);
  const call = (method: string, params: object = {}, sid?: string) => Effect.flatMap(Effect.promise(() => s.chrome.raw(method, params, sid)), (a: any) => (a.error ? Effect.fail(a.error) : Effect.succeed(a)));
  const generation = { directory: "probe", call };
  const inBound = (use: any) => Effect.scoped(Effect.flatMap(bind({ generation, current: Effect.succeed(Option.some(generation)), target: s.tab.targetId, origin: s.origin }), use));
  const names = (copied: any) => Effect.runPromise(inBound((b: any) => Effect.flatMap(worldOf(b), (w: any) => Effect.map(structureOf(w, copied), (r: any) => r.elements.map(({ role, name = "" }: any) => `${role} ${name}`)))));
  const hidden = async () => { const plain: any = await names((t: string) => Effect.succeed(t)), copies: any = await names(structure); return plain.flatMap((t: string, i: number) => (t !== copies[i] ? [`${t.slice(0, 60)} => ${copies[i]!.slice(0, 50)}`] : [])); };
  const read = async () => { const a = await s.answers(); return Effect.runPromise(Effect.result(inBound((b: any) => Effect.flatMap(pageOf(b), (p: any) => readingOf(a, compared, p))))); };
  const watching = async () => {
    const { Scope, Exit } = fx; const scope = await Effect.runPromise(Scope.make());
    const p: any = await Effect.runPromise(Effect.result(Scope.provide(Effect.flatMap(bind({ generation, current: Effect.succeed(Option.some(generation)), target: s.tab.targetId, origin: s.origin }), (b: any) => pageOf(b)), scope)));
    return { read: async () => { const a = await s.answers(); return p._tag === "Failure" ? p : ((await Effect.runPromise(Effect.result(readingOf(a, compared, p.success)))) as any); }, end: () => Effect.runPromise(Scope.close(scope, Exit.void)) };
  };
  const look = async (name: string) => { const w = await watching(); try { return await lookWith(name, w.read); } finally { await w.end(); } };
  const lookWith = async (name: string, read: () => Promise<any>) => {
    const r: any = await read();
    const m = r._tag === "Failure" ? undefined : r.success;
    const view = m?.view; if (!view) { return { verdict: `NO PICTURE ${r.failure.reason ?? JSON.stringify(r.failure).slice(0, 200)}` }; }
    (globalThis as any).firstEnds = (globalThis as any).tally?.length; const data = await s.shoot(view); const second: any = await read(); if (second._tag === "Failure") return { verdict: `NO PICTURE second ${second.failure.reason}` };
    const areas = areasOver(m, second.success); if (!areas) return { verdict: "moved" };
    const made: any = await Effect.runPromise(maskedPicture(data, view, areas));
    const [a, b] = [red(decode(data)), red(decode(Buffer.from(made.png).toString("base64")))];
    await Bun.write(`${import.meta.dir}/shots/${name}-masked.png`, made.png);
    await Bun.write(`${import.meta.dir}/shots/${name}-open.png`, Buffer.from(data, "base64"));
    const g: any = globalThis; if (g.tally) { const o = decode(Buffer.from(made.png).toString("base64")); const by = o.w / view.width; const clear = g.tally.slice(0, g.firstEnds).filter(([st]: any) => st === "clear").flatMap(([, , , boxes]: any) => boxes); g.outside = 0; for (let i = 0; i < o.w * o.h; i++) { const q = i * o.bpp; if (o.out[q] - Math.max(o.out[q + 1], o.out[q + 2]) <= 60) continue; const [x, y] = [(i % o.w) / by, ((i / o.w) | 0) / by]; if (!clear.some((b: any) => { const m = 3 + 0.2 * b.height; return x >= b.x - m && x <= b.x + b.width + m && y >= b.y - m && y <= b.y + b.height + m; })) g.outside++; } }
    return { verdict: a.n === 0 ? "NOTHING DRAWN" : b.n ? `OPEN ${b.n} of ${a.n} at ${b.at}` : "masked", areas: areas.map((x: any) => `${x.reason}:${[x.x, x.y, x.width, x.height].map(Math.round)}`) };
  };
  return { ...s, hidden, read, watching, look };
};
export const run = async (cases: Record<string, Case>, flags: string[] = [], prefs?: object) => {
  if (process.env.FLAGS) flags = process.env.FLAGS.split(" "); const only = process.argv[2] ?? "";
  const s = await open2(cases, flags, prefs); console.log(`# ${s.chrome.version} ${flags}`);
  for (const n of Object.keys(cases).filter((x) => !only || only.split(",").includes(x))) try { await s.go(n); const l = await s.look(n); const h = await s.hidden(); console.log(n.padEnd(20), l.verdict, "| areas", (l.areas ?? []).slice(0, 4).join(" "), "| hides", h.length, h[0] ?? ""); } catch (e) { console.log(n, "PROBE FAILED", String(e).slice(0, 300), JSON.stringify(e).slice(0, 200)); }
  s.stop(); process.exit(0);
};

PROBE
mkdir -p "$RUNNER_TEMP/q/picture-rule"
cat > "$RUNNER_TEMP/q/picture-rule/cost.ts" <<"PROBE"
// usage: cost <rule> [names]   large pages: time of one reading, the longest hold of the thread and the masked share at the top and at the end of the page
import { open2 } from "../picture-code-probe-4/harness4.ts"; process.env["RULE"] = process.argv[2] ?? "b"; const only = process.argv[3]?.split(",");
const id = (n: number) => `8b1f0c52-6f0e-4b9d-9f0a-${(0x2f4c7d1e9a10 + n * 7919).toString(16)}`; const rows = (n: number, o: number, label: (i: number) => string) => `<table>${Array.from({ length: n }, (_, i) => `<tr><td>Order ${i}<td><select aria-label="${label(i)}">${Array.from({ length: o }, (_, x) => `<option>Status ${x}`).join("")}</select>`).join("")}</table>`;
const cases: any = { base200: { html: rows(200, 20, (i) => `Status of order ${i}`) }, ids200: { html: rows(200, 20, (i) => `Status of order ${id(i)}`) }, base500: { html: rows(500, 50, (i) => `Status of order ${i}`) }, ids500: { html: rows(500, 50, (i) => `Status of order ${id(i)}`) }, labels2000: { html: `<table>${Array.from({ length: 2000 }, (_, i) => `<tr><td>Order ${i} for a customer with a long name and an address<td><button aria-label="Delete order ${id(i)}">x</button>`).join("")}</table>` }, lines5000: { html: Array.from({ length: 5000 }, (_, i) => `<p>line <b>${i}</b> of a <i>long</i> page`).join("") } };
const s: any = await open2(cases); const g = globalThis as any; for (const n of Object.keys(cases).filter((x) => !only || only.includes(x))) { await s.go(n); for (const where of ["top", "end"]) { if (where === "end") { await s.tab.ev("scrollTo(0, 1e9)"); await Bun.sleep(200); } await s.tab.ev("globalThis.longest = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) longest = Math.max(longest, e.duration); }).observe({ entryTypes: [\"longtask\"] }); globalThis.was = performance.now(); globalThis.held = 0; globalThis.beat = setInterval(() => { const now = performance.now(); held = Math.max(held, now - was); was = now; }, 4)"); await Bun.sleep(150); await s.tab.ev("held = 0; longest = 0"); let gap = 0, last = performance.now(); const t = setInterval(() => { const now = performance.now(); gap = Math.max(gap, now - last); last = now; }, 5); g.tally = []; const at = performance.now(); const r = await s.read(); const ms = performance.now() - at; clearInterval(t); await Bun.sleep(80); const inPage = await s.tab.ev("clearInterval(beat); Math.round(held) + \" ms, long task \" + Math.round(longest)"); let of = 0, hid = 0; for (const [state, size] of g.tally) { of += size; if (state !== "clear") hid += size; } console.log(`${n} ${where} | ${process.env["RULE"]} | ${Math.round(ms)} ms | thread held ${Math.round(gap)} ms | page held ${typeof inPage === "string" ? inPage : JSON.stringify(inPage)?.slice(0, 200)} ms | masked ${of ? Math.round((100 * hid) / of) : 0} % of ${of} | ${r._tag === "Failure" ? `NO PICTURE ${r.failure.reason}` : `${r.success.areas.length} areas`}`); } } s.stop(); process.exit(0);

PROBE
for i in 1 2 3; do timeout 600 xvfb-run -a bun "$RUNNER_TEMP/q/picture-rule/cost.ts" n || exit 1; done
