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
