import { Effect, readingOf, pageOf, maskedPicture, compared, session, S, clipOf } from "./harness.ts";
const cases: any = {
  small: { html: `<p>${S}</p>` },
  rows: { html: `<table>${Array.from({ length: 4000 }, (_, i) => `<tr><td>row ${i}<td><a href=/x${i}>item <b>${i}</b> name</a><td>value ${i * 7}`).join("")}</table>` },
  gridRows: { html: `<div role=treegrid>${Array.from({ length: 3000 }, (_, i) => `<div role=row><div role=gridcell>row <b>${i}</b></div><div role=gridcell>value ${i * 7}</div></div>`).join("")}</div>` },
  nestedNames: { html: `<div id=h></div>`, after: `let e=h;for(let i=0;i<400;i++){const n=document.createElement("div");n.setAttribute("role","button");e.append(n);e=n}for(let i=0;i<4000;i++){const b=document.createElement("b");b.textContent="word"+i+" ";e.append(b)}` },
  nestedTree: { html: `<div id=h role=tree></div>`, after: `let e=h;for(let i=0;i<60;i++){const n=document.createElement("div");n.setAttribute("role","treeitem");for(let j=0;j<60;j++){const b=document.createElement("div");b.setAttribute("role","treeitem");b.textContent="file-"+i+"-"+j;n.append(b)}e.append(n);e=n}` },
  deep: { html: `<div id=h></div>`, after: `let e=h;for(let i=0;i<3000;i++){const n=document.createElement("div");e.append(n);e=n}e.textContent="x ${S}"` },
  longText: { html: `<p id=h></p>`, after: `h.textContent="some words here ".repeat(60000)` },
  manyMatches: { html: Array.from({ length: 3000 }, () => `<span>${S}</span> `).join("") },
  manyImages: { html: `<style>img{position:fixed;inset:0;width:100vw;height:100vh}</style>` + `<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">`.repeat(3000) },
};
const c = await session(cases); const only = process.argv[2]!.split(",");
for (const name of only) {
  await c.go(name); const t0 = performance.now(); const a = await c.answers(); const asked = performance.now() - t0; let last = performance.now(), longest = 0, going = true;
  const tick = () => { const n = performance.now(); longest = Math.max(longest, n - last); last = n; if (going) setImmediate(tick); }; setImmediate(tick); await Bun.sleep(5); longest = 0;
  const cpu = process.threadCpuUsage(), t1 = performance.now(); const r: any = await Effect.runPromise(Effect.timeoutOption(Effect.result(c.inBound((b: any) => Effect.flatMap(pageOf(b), (p: any) => readingOf(a, compared, p)))), "25 seconds")); const read = performance.now() - t1; const turn = longest; const u = process.threadCpuUsage(cpu);
  let line = `${name.padEnd(13)} nodes ${a.snapshot.documents?.[0].nodes.nodeName.length} snapshot ${Math.round(asked)}ms ${Math.round((a.snapshot.frameSize ?? 0) / 1024)}KiB | reading ${Math.round(read)}ms cpu ${Math.round((u.user + u.system) / 1000)}ms longest turn ${Math.round(turn)}ms`;
  const got = r._tag === "Some" ? r.value : undefined;
  if (got?._tag === "Success") { const v = got.success; const data = await c.shoot(v.view); longest = 0; const t2 = performance.now(); await Effect.runPromise(Effect.timeoutOption(Effect.result(maskedPicture(data, v.view, v.areas)), "25 seconds")); line += ` | areas ${v.areas.length} picture ${Math.round(performance.now() - t2)}ms longest turn ${Math.round(longest)}ms`; const t3 = performance.now(); const w: any = await c.read(); line += ` | with pseudo ${Math.round(performance.now() - t3)}ms ${w._tag}`; } else line += ` | ${got === undefined ? "TIMED OUT" : got.failure.reason}`;
  going = false; await Bun.sleep(1); console.log(line, "rss", Math.round(process.memoryUsage().rss / 1048576) + "MiB");
}
c.stop(); process.exit(0);
