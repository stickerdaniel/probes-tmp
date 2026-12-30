import { A, B, S, runAll } from "./harness.ts";
const q = [S.slice(0, 4), S.slice(4, 8), S.slice(8, 12), S.slice(12)];
const s = `<b class=r>${S}</b>`; const words = "word ".repeat(60);
const all: Record<string, any> = {
  columns: { html: `<div style="columns:3;width:900px;height:200px"><p>${words}</p><p>${words}</p>${s}<p>${words}</p></div>` },
  columnsSplit: { html: `<div class=r style="columns:4 200px;column-fill:auto;height:30px;width:1000px"><span>${q.join("<br>")}</span></div>` },
  columnsTransform: { html: `<div style="columns:3;width:900px;height:200px;transform:scale(.8) rotate(3deg)"><p>${words}</p><p>${words}</p><p style="position:relative;left:10px">${s}</p></div>` },
  columnsVertical: { html: `<div style="columns:3;width:600px;height:500px;writing-mode:vertical-rl"><p>${words}</p>${s}<p>${words}</p>${s}</div>` },
  verticalRl: { html: `<div style="writing-mode:vertical-rl;height:400px">word ${s} word</div>` },
  verticalUpright: { html: `<div style="writing-mode:vertical-rl;text-orientation:upright;height:700px">${s}</div>` },
  verticalLr: { html: `<div style="writing-mode:vertical-lr;height:120px;overflow-wrap:anywhere;margin-left:200px">${s}</div>` },
  sideways: { html: `<div style="writing-mode:sideways-lr;height:300px">w ${s} w</div>` },
  combine: { html: `<div class=r style="writing-mode:vertical-rl;font-size:40px;margin:100px"><span style="text-combine-upright:all">${S}</span></div>` },
  rtl: { html: `<div dir=rtl style="width:600px">שלום ${s} שלום</div>` },
  bidi: { html: `<div class=r dir=rtl style="unicode-bidi:bidi-override">${S}</div>` },
  rotate: { html: `<div style="padding:200px"><b class=r style="display:inline-block;transform:rotate(35deg) skewX(20deg)">${S}</b></div>` },
  perspective: { html: `<div style="perspective:400px;padding:150px"><div class=r style="transform:rotateY(50deg) translateZ(80px);width:300px">${S}</div></div>` },
  preserve3d: { html: `<div style="perspective:500px;padding:150px"><div style="transform-style:preserve-3d;transform:rotateX(40deg)"><div class=r style="transform:translateZ(120px) rotateZ(20deg);width:300px">${S}</div></div></div>` },
  individual: { html: `<div class=r style="rotate:20deg;scale:1.6;translate:200px 200px;width:300px">${S}</div>` },
  zoomBody: { html: `<style>body{zoom:1.5}</style><p>words</p>${s}` },
  zoomSmall: { html: `<style>body{zoom:.6}</style><p>words</p><div style="height:500px"></div>${s}` },
  zoomNested: { html: `<div style="zoom:2;margin-left:60px"><div style="zoom:1.3;padding:30px">${s}</div></div>` },
  zoomHtml: { html: `<style>html{zoom:1.7}</style><p>words</p>${s}<input type=password value=correcthorse>` },
  zoomField: { html: `<div style="zoom:1.8;padding:40px"><input class=r value="${S}" size=24></div>` },
  zoomScrolled: { html: `<style>html{zoom:1.7}</style><div style="height:1500px"></div>${s}<div style="height:1500px"></div>`, after: `document.querySelector("b").scrollIntoView({block:"center"})` },
  sticky: { html: `<div style="height:300px;overflow:auto;border:1px solid"><div style="position:sticky;top:0;background:#fff">${s}</div><div style="height:2000px">x</div></div>`, after: `document.querySelector("div").scrollTop=700` },
  stickyPage: { html: `<div style="height:200px">x</div><div style="position:sticky;top:10px">${s}</div><div style="height:4000px">x</div>`, after: `scrollTo(0,1200)` },
  stickyBoth: { html: `<div style="height:300px;width:500px;overflow:auto"><table style="width:2000px"><tr>${`<th>head</th>`.repeat(5)}<tr><td style="position:sticky;left:0;background:#fff">${s}</td>${`<td>${"x".repeat(40)}</td>`.repeat(5)}</tr>${"<tr><td>r</td></tr>".repeat(40)}</table></div>`, after: `const d=document.querySelector("div");d.scrollLeft=600;d.scrollTop=20` },
  fixedScrolled: { html: `<div style="position:fixed;top:40px;left:50px">${s}</div><div style="height:4000px;width:4000px"></div>`, after: `scrollTo(700,900)` },
  fixedInTransform: { html: `<div style="transform:translate(80px,60px);width:600px;height:4000px"><div style="position:fixed;top:900px;left:20px">${s}</div></div>`, after: `scrollTo(0,500)` },
  scrollers: { html: `<div style="height:200px;overflow:auto"><div style="height:600px"></div><div style="height:150px;width:300px;overflow:auto"><div style="height:400px;width:900px"></div><div style="padding-left:300px;width:900px">${s}</div></div><div style="height:600px"></div></div>`, after: `const [a,,b]=document.querySelectorAll("div");a.scrollTop=600;b.scrollTop=999;b.scrollLeft=250` },
  anchorPos: { html: `<div style="height:260px;overflow:auto;position:static"><div style="height:500px"></div><button style="anchor-name:--a">anchor</button><div style="height:900px"></div></div><div style="position:fixed;position-anchor:--a;top:anchor(bottom);left:anchor(left)">${s}</div>`, after: `document.querySelector("div").scrollTop=420` },
  anchorPopover: { html: `<div id=d style="height:300px;overflow:auto"><div style="height:500px"></div><button id=k popovertarget=p style="anchor-name:--a">anchor</button><div style="height:900px"></div></div><div popover id=p style="position:absolute;position-anchor:--a;inset:auto;top:anchor(bottom);left:anchor(right);margin:0">${s}</div>`, after: `d.scrollTop=300;p.showPopover();await new Promise(r=>setTimeout(r,100));d.scrollTop=450` },
};
const mod = Number(process.argv[3] ?? -1); const names = Object.keys(all);
await runAll(mod < 0 ? all : Object.fromEntries(names.filter((_, i) => i % 2 === mod).map((n) => [n, all[n]])), process.argv[4] ? process.argv[4].split(" ") : []);
