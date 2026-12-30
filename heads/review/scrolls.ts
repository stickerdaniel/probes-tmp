import { S, runAll } from "./harness.ts";
const s = `<b class=r>${S}</b>`; const w = (n: number) => "word ".repeat(n); const tall = `<div style="height:3000px"></div>`;
const all: Record<string, any> = {
  rtlPage: { bare: false, html: `<script>document.documentElement.dir="rtl"</script><p>${s} word</p>${tall}` },
  rtlPageWide: { html: `<script>document.documentElement.dir="rtl"</script><div style="width:3000px"><p>${s} word</p><p style="margin-right:1500px">${s}</p></div>${tall}`, after: `scrollTo(-900,0)` },
  verticalPage: { html: `<script>document.documentElement.style.writingMode="vertical-rl"</script><p>${w(900)} ${s}</p><p>${s}</p>`, after: `document.querySelectorAll("b")[0].scrollIntoView({block:"center",inline:"center"})` },
  rtlScroller: { html: `<div id=d dir=rtl style="width:400px;overflow:auto"><div style="width:1500px"><span style="margin-right:600px">${s}</span></div></div>`, after: `d.scrollLeft=-450` },
  verticalScroller: { html: `<div id=d style="writing-mode:vertical-rl;width:400px;height:200px;overflow:auto">${w(300)}${s}${w(40)}</div>`, after: `document.querySelector("b").scrollIntoView({block:"center"})` },
  columnReverse: { html: `<div id=d style="display:flex;flex-direction:column-reverse;height:200px;overflow:auto"><div>last</div><div style="height:400px">x</div><div>${s}</div><div style="height:400px">x</div></div>`, after: `d.scrollTop=-350` },
  bodyScroller: { html: `<style>html{overflow:hidden;height:100%}body{overflow:auto;height:100vh;margin:0}</style>${tall}${s}${tall}`, after: `document.querySelector("b").scrollIntoView({block:"center"})` },
  htmlShifted: { html: `<style>html{margin:40px;border:5px solid blue;position:relative;top:30px;left:25px}</style>${s}${tall}`, after: `scrollTo(0,20)` },
  htmlTransformed: { html: `<style>html{transform:translate(50px,70px) scale(1.2);transform-origin:0 0}</style>${s}${tall}`, after: `scrollTo(0,30)` },
  rowTransform: { html: `<table><tr style="transform:translate(200px,80px)"><td>${s}</td></tr><tr style="position:relative;top:120px"><td>${s}</td></tr></table>` },
  collapsedTable: { html: `<table style="border-collapse:collapse"><thead style="position:sticky;top:0"><tr><th>${s}</th></tr></thead><tbody>${"<tr><td>row</td></tr>".repeat(200)}</tbody></table>`, after: `scrollTo(0,900)` },
  blockInInline: { html: `<span style="position:relative;left:150px;top:30px">a<div>${s}</div>b ${s}</span>` },
  scrollSnap: { html: `<div id=d style="display:flex;width:400px;overflow:auto;scroll-snap-type:x mandatory">${`<div style="flex:0 0 400px;scroll-snap-align:start">slide</div>`.repeat(3)}<div style="flex:0 0 400px;scroll-snap-align:start">${s}</div></div>`, after: `d.scrollLeft=1200` },
  willChange: { html: `<div style="will-change:transform;height:150px;overflow:auto" id=d>${tall}${s}${tall}</div>`, after: `document.querySelector("b").scrollIntoView({block:"center"})` },
  svgZoomed: { html: `<svg width=300 height=100 style="overflow:visible;zoom:.5;margin:60px"><text x=320 y=40 fill=red font-size=30>${S}</text></svg>` },
  svgPartly: { html: `<div style="width:500px;overflow:auto" id=d><svg width=1400 height=200 viewBox="0 0 2800 400"><text x=500 y=200 font-size=60 fill=red>${S}</text></svg></div>`, after: `d.scrollLeft=430` },
  fragmentsSelected: { html: `<div class=r style="columns:2;width:700px;color:#00f">${w(60)}<mark class=r>${S}</mark> ${w(5)}</div>`, after: `getSelection().selectAllChildren(document.querySelector("mark"))` },
  negativeMargin: { html: `<div style="margin:100px"><div style="margin:-60px 0 0 -70px;position:relative;z-index:3">${s}</div></div>` },
  gridAreaStretch: { html: `<div style="display:grid;place-content:center;height:500px;position:relative"><div style="position:absolute;inset:auto 30px 40px auto">${s}</div></div>` },
  dialogScrolled: { html: `${tall}<dialog id=g style="height:200px;overflow:auto"><div style="height:500px"></div>${s}<div style="height:500px"></div></dialog>`, after: `scrollTo(0,800);g.showModal();document.querySelector("dialog b").scrollIntoView({block:"center"})` },
};
const names = Object.keys(all), mod = Number(process.argv[3] ?? -1);
await runAll(mod < 0 ? all : Object.fromEntries(names.filter((_, i) => i % 2 === mod).map((n) => [n, all[n]])));
