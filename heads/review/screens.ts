import { S, session, clipOf } from "./harness.ts";
const s = `<b class=r>${S}</b>`; const kind = process.argv[2]!; const esc = (h: string) => h.replaceAll('"', "&quot;");
const red = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="100%" height="100%" fill="red"/></svg>`)}`;
const cases: any = {
  mixed: { html: `<div style="height:700px;width:3000px"></div><p style="margin-left:500px">${s} <input class=r type=text value="${S}" size=24> <img src="${red}"></p><div style="position:fixed;top:120px;left:80px">${s}</div><iframe width=300 height=60 srcdoc="${esc(`<b style='color:red'>${S}</b>`)}"></iframe><svg width=60 height=60 style="overflow:visible"><text x=80 y=20 fill=red>${S}</text></svg><div style="height:3000px"></div>`, after: `document.querySelector("p").scrollIntoView({block:"center",inline:"center"})` },
  wide: { html: `<div style="width:1200px;display:flex;justify-content:space-between">${s}${s}${s}</div><div style="columns:1">${s}</div><div style="position:fixed;right:0;bottom:60px">${s}</div>` },
  rest: { html: `<marquee behavior=alternate width=400>${s}</marquee><i style="color:red">x</i>` },
  svgBase: { html: `<svg width=50 height=50 style="overflow:visible;margin:60px"><text x=80 y=20 dominant-baseline=hanging fill=red>${S}</text><text x=80 y=90 dominant-baseline=text-after-edge font-size=30 fill=red>${S}</text><text x=80 y=120 baseline-shift=super style="font-size:30px" dy="1.2em" fill=red>${S}</text></svg>` },
  timeline: { html: `<style>@keyframes m{to{transform:translate(300px,200px)}}#k{animation:m linear;animation-timeline:scroll(root)}</style><div id=k style="position:fixed;top:50px">${s}</div><div style="height:3000px"></div>`, after: `scrollTo(0,900)` },
  clobber: { html: `<style>#f::selection{text-shadow:0 60px 0 red}</style><form id=f class=r><input name=assignedSlot><input name=parentElement><input name=getRootNode><p style="color:red">${S}</p></form>`, after: `getSelection().selectAllChildren(document.querySelector("#f p"))` },
  selected: { html: `<p class=r>${S}</p>`, after: `getSelection().selectAllChildren(document.querySelector("p"))` },
};
const prefs = (z: number) => ({ partition: { default_zoom_level: { x: Math.log(z) / Math.log(1.2) } } });
const setups: Record<string, [string[], object | undefined, number]> = { f1: [["--force-device-scale-factor=1"], undefined, 1], f3: [["--force-device-scale-factor=3"], undefined, 1], z05: [[], prefs(0.5), 1], z3f2: [["--force-device-scale-factor=2"], prefs(3), 1], z110: [["--force-device-scale-factor=1.5"], prefs(1.1), 1], pinch: [["--force-device-scale-factor=2"], undefined, 3] };
for (const k of kind.split(",")) { const [flags, p, pinch] = setups[k]!; const c = await session(cases, flags, p); console.log("##", k, "dpr", await c.tab.ev("devicePixelRatio"));
  for (const name of Object.keys(cases)) { if (k !== "f1" && !["mixed", "wide"].includes(name)) continue; await c.go(name); if (pinch > 1) { await c.tab.call("Emulation.setPageScaleFactor", { pageScaleFactor: pinch }); await c.tab.ev(`document.querySelector("b").scrollIntoView({block:"center",inline:"center"})`); await Bun.sleep(200); }
    const l: any = await c.look(name + "-" + k, process.env.SAVE); console.log(name.padEnd(9), l.verdict, "|", (l.areas ?? []).slice(0, 7).join(" "), "|", l.view ? JSON.stringify(clipOf(l.view)) : ""); }
  c.stop(); }
process.exit(0);
