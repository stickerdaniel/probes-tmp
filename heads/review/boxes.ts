import { S, session, viewOf, Effect, tree } from "./harness.ts";
const { documentsOf } = await import(`${tree}/packages/browser/authoring/drawn.ts`);
const w = (n: number) => "word ".repeat(n); const s = `<b class=r>${S}</b>`;
const cases: any = {
  paragraphAcross: { html: `<div style="columns:3;width:900px"><p>${w(70)}your key is ${s} keep it. ${w(50)}</p></div>` },
  codesByBreaks: { html: `<div style="columns:2;width:700px">first<br>second<br>third<br>${s}<br>fifth<br>${s}</div>` },
  splitValue: { html: `<div style="columns:4 200px;column-fill:auto;height:30px;width:1000px"><b class=r>${S.slice(0, 8)}<br>${S.slice(8)}</b></div>` },
  scrolledAway: { html: `<div style="columns:300px;width:1200px;height:300px;overflow:auto;column-fill:auto"><p>${w(330)} ${s} ${w(200)}</p></div>`, after: `document.querySelector("div").scrollLeft=900` },
};
const c = await session(cases);
for (const name of Object.keys(cases)) {
  await c.go(name); const a = await c.answers(); const view = await Effect.runPromise(viewOf(a.metrics)); const docs: any = await Effect.runPromise(documentsOf(a.snapshot, view));
  const r = ({ x, y, width, height }: any) => [x, y, width, height].map(Math.round).join(",");
  for (const l of docs[0].laid) if (l.text && (S.includes(l.text) )) console.log(name, "| layout box", r(l.box), "| text boxes", l.lines.map(r).join(" "), "| drawn at", JSON.stringify(await c.tab.ev(`[...document.querySelectorAll("b")].flatMap(b=>[...b.getClientRects()].map(q=>[q.x,q.y,q.width,q.height].map(Math.round).join()))`)));
  const l: any = await c.look(name); console.log("   ", l.verdict);
}
c.stop(); process.exit(0);
