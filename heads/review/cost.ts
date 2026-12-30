import { Effect, readingOf, pageOf, compared, session, worldOf, fx } from "./harness.ts";
const nest = (d: number, w: number, tag: string) => ({ html: `<div id=h></div>`, after: `let e=h;for(let i=0;i<${d};i++){const n=document.createElement("div");n.setAttribute("role","button");e.append(n);e=n}for(let i=0;i<${w};i++){const b=document.createElement("${tag}");b.textContent="word"+i+" ";e.append(b)}` });
const c = await session({ b20: nest(20, 2000, "b"), span20: nest(20, 2000, "span"), b1: nest(1, 2000, "b"), rows: { html: `<table>${Array.from({ length: 1500 }, (_, i) => `<tr><td>row ${i}<td><a href=/x${i}>item <b>${i}</b> name</a><td>value ${i * 7}`).join("")}</table>` } });
function walk(this: any) {
  const all = [...(document as any).querySelectorAll("*")]; const out: any = { count: all.length }; const time = (n: string, f: () => unknown) => { const t = performance.now(); f(); out[n] = Math.round(performance.now() - t); };
  time("style", () => all.forEach((e) => (globalThis as any).getComputedStyle(e).display));
  const roles: any[] = []; time("role", () => all.forEach((e) => roles.push(this.role(e))));
  const named = all.filter((_, i) => roles[i] && !["none", "generic"].includes(roles[i])); out.named = named.length;
  time("nameLeaves", () => named.filter((e: any) => e.children.length === 0).forEach((e) => this.name(e)));
  time("nameOthers", () => named.filter((e: any) => e.children.length > 0).forEach((e) => this.name(e)));
  return JSON.stringify(out);
}
for (const n of process.argv[2] ? process.argv[2].split(",") : ["b20", "span20", "b1", "rows"]) {
  await c.go(n); const a = await c.answers(); const said: string[] = []; const at = performance.now();
  await Effect.runPromise(c.inBound((b: any) => Effect.gen(function* (): any {
    const w: any = yield* worldOf(b); let t = performance.now(); const lap = (s: string) => { said.push(`${s} ${Math.round(performance.now() - t)}ms`); t = performance.now(); };
    yield* w.named; lap("named"); said.push(yield* w.ask(walk, fx.Schema.String)); lap("walk");
    const p: any = yield* pageOf(b); lap("page"); const names = yield* p.names; lap(`names ${names.length}`);
    yield* Effect.result(readingOf(a, compared, p)); lap("reading");
  })));
  console.log(n, said.join(" | "), Math.round(performance.now() - at) + "ms");
}
c.stop(); process.exit(0);
