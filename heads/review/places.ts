import { S, session } from "./harness.ts";
const t = (x: number, y: number, size: number, e = "") => `<text x=${x} y=${y} font-size=${size} fill=red ${e}>${S}</text>`; const w = (n: number) => "word ".repeat(n);
const cases: any = {
  paragraphAcross: { html: `<div style="columns:3;width:900px"><p>${w(70)}your key is <b class=r>${S}</b> keep it. ${w(50)}</p></div>` },
  oneNode: { html: `<div class=k style="columns:4 200px;column-fill:auto;height:30px;width:1000px;overflow-wrap:anywhere;color:red">${S}${S}${S}</div>` },
  insideCut: { html: `<div style="margin-left:-300px"><svg width=700 height=250 viewBox="0 0 2800 1000">${t(700, 500, 130)}</svg></div>` },
  axisLabel: { html: `<svg width=400 height=200 viewBox="0 0 800 400" style="overflow:visible;margin:40px">${t(810, 200, 40)}</svg>` },
  svgTextLength: { html: `<svg width=60 height=60 style="overflow:visible;margin:50px">${t(0, 20, 20, "textLength=700 lengthAdjust=spacingAndGlyphs")}</svg>` },
  plainSvg: { html: `<svg width=400 height=200 style="overflow:visible;margin:40px">${t(420, 100, 20)}</svg>` },
  picker: { html: `<style>select,::picker(select){appearance:base-select}optgroup,option{color:red}</style><select aria-label=x><button>pick</button><optgroup label="${S}"><option style="color:blue">one</optgroup></select>`, open: true },
};
for (const zoom of [undefined, 0.5]) { const c = await session(cases, [], zoom ? { partition: { default_zoom_level: { x: Math.log(zoom) / Math.log(1.2) } } } : undefined); console.log("## zoom", zoom ?? 1);
  for (const n of Object.keys(cases)) { await c.go(n); if (cases[n].open) { await c.tab.call("Runtime.evaluate", { expression: `document.querySelector("select").showPicker()`, userGesture: true }); await Bun.sleep(300); }
    const rects = await c.tab.ev(`(()=>{const w=document.createTreeWalker(document.body,4);const out=[];for(let n;n=w.nextNode();){if(!n.data.includes(${JSON.stringify(S)}))continue;const r=document.createRange();r.selectNodeContents(n);const e=n.parentElement.getBoundingClientRect();out.push("range "+[...r.getClientRects()].map(q=>[q.x,q.y,q.width,q.height].map(Math.round).join()).join(" ")+" | element "+[e.x,e.y,e.width,e.height].map(Math.round).join())}return out})()`);
    const l: any = await c.look(n); console.log(n.padEnd(16), JSON.stringify(rects).slice(0, 230), "|", l.verdict, "at dpr", await c.tab.ev("devicePixelRatio")); }
  c.stop(); }
process.exit(0);
