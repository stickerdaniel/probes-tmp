import { Effect, readingOf, pageOf, compared, session } from "./harness.ts";
const nest = (d: number, w: number) => ({ html: `<div id=h></div>`, after: `let e=h;for(let i=0;i<${d};i++){const n=document.createElement("div");n.setAttribute("role","button");e.append(n);e=n}for(let i=0;i<${w};i++){const b=document.createElement("b");b.textContent="word"+(i%1000)+" ";e.append(b)}` });
const rows = (n: number) => ({ html: `<table>${Array.from({ length: n }, (_, i) => `<tr><td>row ${i}<td><a href=/x${i}>item <b>${i}</b> name</a><td>value ${i % 900}`).join("")}</table>` });
const matches = (n: number) => ({ html: Array.from({ length: n }, (_, i) => `<span>AKIA${String(1000 + i)}Zq7Rk2mXw</span> `).join("") });
const c = await session({ n20x2000: nest(20, 2000), n50x2000: nest(50, 2000), n400x4000: nest(400, 4000), rows1000: rows(1000), rows4000: rows(4000), match300: matches(300), match1000: matches(1000) });
const cpu = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
for (const n of process.argv[2]!.split(",")) {
  await c.go(n); const a = await c.answers();
  for (const round of [1, 2]) {
    let last = cpu(), longest = 0, going = true; const start = last; const tick = () => { const now = cpu(); longest = Math.max(longest, now - last); last = now; if (going) setImmediate(tick); }; setImmediate(tick);
    let late = 0; const due = performance.now() + 100; const timer = setTimeout(() => { late = performance.now() - due; }, 100);
    const t = performance.now(); const r: any = await Effect.runPromise(Effect.result(c.inBound((b: any) => Effect.flatMap(pageOf(b), (p: any) => readingOf(a, compared, p))))); const took = performance.now() - t; going = false; clearTimeout(timer);
    console.log(n.padEnd(10), round, "nodes", a.snapshot.documents[0].nodes.nodeName.length, r._tag === "Success" ? `areas ${r.success.areas.length}` : `no picture: ${r.failure.reason}`, "| wall", Math.round(took) + "ms cpu", Math.round(last - start) + "ms longest turn cpu", Math.round(longest) + "ms | a timer of 100 ms came late by", Math.round(late) + "ms");
  }
}
c.stop(); process.exit(0);
