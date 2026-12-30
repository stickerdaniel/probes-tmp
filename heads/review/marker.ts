import { Effect, session, compared, readingOf, pageOf } from "./harness.ts";
const { picturePage } = await import(`${process.env.TREE}/fixtures/site/pictures.ts`);
const names = ["content", "marker", "markerContent", "alternativeText"];
const c = await session(Object.fromEntries(names.map((n) => [n, { html: picturePage(n, ""), bare: true }])));
const round = (b: any) => [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 10) / 10).join();
for (const n of names) {
  await c.go(n); const a = await c.answers(); const d = a.snapshot.documents[0], s = a.snapshot.strings;
  d.layout.nodeIndex.forEach((node: number, i: number) => { const name = s[d.nodes.nodeName[node]]; if (/^::|IMG|LI|#text/.test(name)) console.log(n, name, "id", d.nodes.backendNodeId[node], "bounds", d.layout.bounds[i].join(), "text", s[d.layout.text[i]] ?? "", "root", JSON.stringify((() => { const at = d.nodes.shadowRootType?.index.indexOf(node) ?? -1; return at < 0 ? "" : s[d.nodes.shadowRootType.value[at]]; })()), "parent", s[d.nodes.nodeName[d.nodes.parentIndex[node]]]); });
  const r: any = await Effect.runPromise(Effect.result(c.inBound((b: any) => Effect.flatMap(pageOf(b), (p: any) => readingOf(a, compared, { ...p, placesOf: (nodes: any) => Effect.tap(p.placesOf(nodes), (places: any) => Effect.sync(() => console.log("  asked", JSON.stringify(nodes), "places", places.map((l: any) => l.map(round).join(" / ")).join(" | ")))) })))));
  console.log(n, r._tag, r.failure?.reason ?? JSON.stringify(r.success?.areas));
}
c.stop(); process.exit(0);
