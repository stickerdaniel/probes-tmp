import { decode, load, start } from "../pages/lib.ts";
export { decode, load, start };
export const tree = process.env.TREE!;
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
export const { pageOf } = await import(`${authoring}/page.ts`);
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
  const inBound = (use: (bound: any) => any) => Effect.scoped(Effect.gen(function* (): any { return yield* use(yield* bind({ generation, current: Effect.succeed(Option.some(generation)), target: tab.targetId, origin })); }));
  const names = (copied: any) => Effect.runPromise(Effect.map(inWorld((w) => structureOf(w, copied)), (s: any) => s.elements.map(({ role, name = "" }: any) => `${role} ${name}`))) as Promise<string[]>;
  const answers = async () => ({ metrics: await tab.call("Page.getLayoutMetrics"), snapshot: await tab.call("DOMSnapshot.captureSnapshot", snapshotAsked) });
  const read = async () => { const a = await answers(); return Effect.runPromise(Effect.result(Effect.gen(function* (): any { return yield* inBound((b: any) => Effect.flatMap(pageOf(b), (p: any) => readingOf(a, compared, p))); }))) as Promise<any>; };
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
  return { chrome, tab, go, read, shoot, look, hidden, names, answers, inWorld, origin, inBound, stop: () => { chrome.stop(); server.stop(true); } };
};
export const runAll = async (cases: Record<string, Case>, flags: string[] = [], prefs?: object, only = process.argv[2] ?? "") => {
  if (process.env.FLAGS) flags = process.env.FLAGS.split(" "); const s = await session(cases, flags, prefs); console.log(`# ${s.chrome.version} flags ${flags} load ${await load()} dpr ${await s.tab.ev("devicePixelRatio")}`);
  for (const name of Object.keys(cases).filter((n) => only === "" || only.split(",").includes(n))) {
    try { await s.go(name); const hides = await s.hidden(); const l: any = await s.look(name); console.log(`${name.padEnd(22)} ${l.verdict} | areas ${(l.areas ?? []).slice(0, 5).join(" ")} | structure hides ${hides.length}: ${hides.slice(0, 2).join(" ;; ")}`); } catch (e) { console.log(name, "PROBE FAILED", String(e).slice(0, 300)); }
  }
  s.stop(); process.exit(0);
};
