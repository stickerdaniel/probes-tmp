import { S, session, Effect, maskedPicture, decode, redPixels } from "./harness.ts";
const comp = (tag: string, inner: string, mode = "closed") => `<script>customElements.define("${tag}",class extends HTMLElement{constructor(){super();this.attachShadow({mode:"${mode}"}).innerHTML=${JSON.stringify(inner)}}})</script>`;
const base = `<style>select,::picker(select){appearance:base-select}option{color:red}</style>`;
const cases: any = {
  placeholderShadow: { html: `<style>input::placeholder{color:red;text-shadow:0 14px 0 red,300px 0 0 red}input{height:60px;width:600px;overflow:visible}</style><input placeholder="${S}">` },
  areaShadow: { html: `<style>textarea::placeholder{color:red;text-shadow:0 200px 0 red}</style><textarea placeholder="${S}"></textarea>` },
  detailsFilter: { html: `<style>details::details-content{filter:drop-shadow(0 60px 0 red)}</style><details open><summary>x</summary><b class=r>${S}</b></details>` },
  detailsColumns: { html: `<style>details::details-content{columns:2}</style><details open style="width:700px"><summary>x</summary>one<br>two<br>three<br><b class=r>${S}</b></details>` },
  closedFilter: { html: `<x-e><b class=r>${S}</b></x-e>${comp("x-e", `<div style="filter:drop-shadow(0 60px 0 red)"><slot></slot></div>`)}` },
  closedFirstLine: { html: `<x-g><b class=r>${S}</b></x-g>${comp("x-g", `<style>div::first-line{text-shadow:0 60px 0 red}</style><div><slot></slot></div>`)}` },
  svgFilterAncestor: { html: `<svg width=0 height=0><filter id=f x=0 y=0 width=1 height=3><feOffset dy=60 /></filter></svg><div style="filter:url(#f)"><b class=r>${S}</b></div>` },
  brokenAlt: { html: `<p><img class=r alt="${S}" src="/none.png"></p>` },
  brokenAltInline: { html: `<p style="width:120px;overflow-wrap:anywhere">word <img class=r alt="${S} and some more words here" src="/none.png"> end</p>` },
  pickerPlain: { html: `${base}<select id=s aria-label=x><button>pick</button><option value=1>${S}<option>two</select>`, open: true },
  pickerLabel: { html: `${base}<select id=s aria-label=x><button>pick</button><option value=1 label="${S}">a<option>two</select>`, open: true },
  pickerGroup: { html: `${base}<style>optgroup{color:red}</style><select id=s aria-label=x><button>pick</button><optgroup label="${S}"><option style="color:blue">one</optgroup></select>`, open: true },
  listbox: { html: `<select multiple class=r size=4><option>${S}<option>two</select>` },
  fileName: { html: `<input type=file class=r>` },
  submitDefault: { html: `<input type=submit class=r value="${S}" style="text-shadow:0 50px 0 red">` },
  dateField: { html: `<input type=date class=r value=2026-01-02>` },
  autoAnimate: { html: `<style>@keyframes c{from{color:red}to{color:red}}</style><b style="animation:c 1s infinite">${S}</b>` },
  popoverTop: { html: `<div popover=manual id=p class=r style="inset:auto;top:100px;left:100px;filter:none">${S}</div>`, after: `p.showPopover()` },
  objectFallback: { html: `<object data="/none" type="application/x-none"><b class=r>${S}</b></object>` },
  viewportUnits: { html: `<div style="container-type:inline-size;width:50vw"><b class=r style="font-size:9cqw">${S}</b></div>` },
};
const c = await session(cases); const only = process.argv[2] ?? "";
for (const n of Object.keys(cases).filter((x) => !only || only.split(",").includes(x))) { await c.go(n); if (cases[n].open) { await c.tab.call("Runtime.evaluate", { expression: `document.querySelector("select").showPicker()`, userGesture: true }); await Bun.sleep(300); }
  const h = await c.hidden(); const f = await c.read(); if (f._tag === "Failure") { console.log(n.padEnd(18), "NO PICTURE", f.failure.reason); continue; } const d = await c.shoot(f.success.view); const m: any = await Effect.runPromise(maskedPicture(d, f.success.view, f.success.areas)); await Bun.write(`shots/${n}-masked.png`, m.png);
  const [a, b] = [redPixels(decode(d)), redPixels(decode(Buffer.from(m.png).toString("base64")))]; console.log(n.padEnd(18), b.n ? `OPEN ${b.n} of ${a.n} at ${b.at}` : a.n ? "masked" : "NOTHING DRAWN", "| structure hides", h.length, h[0] ?? "", "|", f.success.areas.slice(0, 4).map((x: any) => `${x.reason}:${[x.x, x.y, x.width, x.height].map(Math.round)}`).join(" ")); }
c.stop(); process.exit(0);
