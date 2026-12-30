import { S, runAll, session } from "./harness.ts";
const face = (up: number, down: number, name = "F", more = "") => `<style>@font-face{font-family:${name};src:local("DejaVu Sans"),local("Liberation Sans");ascent-override:${up}%;descent-override:${down}%;line-gap-override:0%;${more}}</style><div style="height:60px"></div>`;
const t = (css: string, tag = "b", inner = S) => `<${tag} class=r style="${css}">${inner}</${tag}>`;
const F = "font:40px F";
const all: Record<string, any> = {
  metricsTight: { html: face(30, 0) + t(F) },
  metricsShort: { html: face(60, 15) + t(F) },
  metricsUsual: { html: face(90, 22, "F", "size-adjust:107%") + t(F, "b", S + "gjpq|") },
  metricsBelow: { html: face(90, 0) + t(F, "b", S + "gjpq") },
  tightInput: { html: face(30, 0) + `<input class=r value="${S}" size=30 style="${F};padding:0;border:0">` },
  tightButtonInput: { html: face(30, 0) + `<input type=button class=r value="${S}" style="${F};padding:0;border:0;background:none;line-height:0;height:14px">` },
  tightButton: { html: face(30, 0) + `<button class=r style="${F};padding:0;border:0;background:none">${S}</button>` },
  tightSelect: { html: face(30, 0) + `<select class=r style="${F};padding:0;border:0"><option>${S}</select>` },
  tightArea: { html: face(30, 0) + `<textarea class=r style="${F};padding:0;border:0;width:600px;height:14px;overflow:visible">${S}</textarea>` },
  tightPlaceholder: { html: face(30, 0) + `<input placeholder="${S}" size=30 style="${F};padding:0;border:0"><style>::placeholder{color:red}</style>` },
  tightPassword: { html: face(30, 0) + `<input type=password class=r value="correct" style="${F};padding:0;border:0">` },
  tightBefore: { html: face(30, 0) + `<style>.q::before{content:"${S}";${F};color:red}</style><p class=q>a</p>` },
  tightMarker: { html: face(30, 0) + `<style>li{${F}}li::marker{content:"${S} ";color:red}</style><ul style="padding-left:500px"><li>one</ul>` },
  tightLetter: { html: face(30, 0) + `<style>p::first-letter{font:60px F}</style>` + t("font:20px sans-serif", "p") },
  tightSvg: { html: face(30, 0) + `<svg width=700 height=100 style="overflow:visible"><text x=10 y=20 fill=red style="${F}">${S}</text></svg>` },
  tightRotated: { html: face(30, 0) + `<div style="padding:200px;transform:rotate(30deg)">${t(F)}</div>` },
  tightVertical: { html: face(30, 0) + `<div style="writing-mode:vertical-rl;height:600px;margin-left:200px">${t(F)}</div>` },
  tightCaps: { html: face(60, 10) + t(F + ";font-variant-caps:small-caps") },
  tightUpper: { html: face(60, 10) + t(F + ";text-transform:uppercase") },
  spacingSix: { html: `<b class=r style="letter-spacing:-6px;margin-left:200px">${S}</b>` },
  spacingTwenty: { html: `<b class=r style="font-size:40px;letter-spacing:-40px;margin-left:800px">${S}</b>` },
  spacingRight: { html: `<div class=r style="direction:rtl;font-size:40px;letter-spacing:-30px;width:900px">${S}</div>` },
  spacingEm: { html: t("letter-spacing:-.02em") },
  serifItalic: { html: t("font:italic 40px serif") + "<br>" + t("font:italic 40px serif", "i", `${S} f`) },
  emphasis: { html: t("text-emphasis:filled red;margin:30px", "p") },
  emphasisUnder: { html: t("text-emphasis:filled red;text-emphasis-position:under left;margin:30px", "p") },
  emphasisSesame: { html: t("text-emphasis:sesame red;font-size:40px;margin:60px", "p") },
  wordsClose: { html: `<button class=r style="word-spacing:-100px;padding-left:200px">Bearer correcthorse</button>` },
  wordsTight: { html: `<button class=r style="font-size:40px;word-spacing:-.05em">Bearer correcthorse</button>` },
  featured: { html: t('font-feature-settings:"tnum","ss01";font-variation-settings:"wght" 500') },
  slotted: { html: face(30, 0) + `<div id=h>${t("")}</div><script>h.attachShadow({mode:"closed"}).innerHTML="<style>p::first-line{${F}}</style><p><slot></slot></p>"</script>` },
  underline: { html: `<p style="margin:30px;text-decoration:underline red;text-underline-offset:9px">${S}</p>` },
  underlineNear: { html: `<p style="margin:30px;font-size:40px;text-decoration:underline red 2px;text-underline-offset:12px">${S}gjpq</p>` },
  underlineWavy: { html: `<p style="margin:30px;font-size:40px;text-decoration:underline red wavy 2px;text-underline-offset:16px">${S}gjpq</p>` },
  overline: { html: `<p style="margin:30px;text-decoration:overline red 8px">${S}</p>` },
  accents: { html: t("font-size:40px;margin-top:60px", "p", `${S}\u1EC2\u0302\u0302\u0302\u0302\u0302`) },
};
if (process.argv[2] === "measure") {
  const c = await session(all);
  for (const n of Object.keys(all)) { await c.go(n); console.log(n, JSON.stringify(await c.tab.ev(`(()=>{const e=document.querySelector(".r")??document.querySelector("p");const s=getComputedStyle(e);const y=new OffscreenCanvas(1,1).getContext("2d");y.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(" ");const x=document.createElement("canvas").getContext("2d");x.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(" ");x.letterSpacing=s.letterSpacing==="normal"?"0px":s.letterSpacing;x.fontVariantCaps=s.fontVariantCaps;const m=x.measureText((e.value??e.textContent).trim().split(/\\s+/)[0]);const r=new Range();r.selectNodeContents(e);const b=r.getBoundingClientRect();const o=y.measureText((e.value??e.textContent).trim());return {off:[o.actualBoundingBoxAscent,o.fontBoundingBoxAscent,o.fontBoundingBoxDescent],font:x.font,short:s.font,caps:x.fontVariantCaps,ls:x.letterSpacing,a:m.actualBoundingBoxAscent,d:m.actualBoundingBoxDescent,l:m.actualBoundingBoxLeft,r:m.actualBoundingBoxRight,w:m.width,fa:m.fontBoundingBoxAscent,fd:m.fontBoundingBoxDescent,h:b.height,bw:b.width}})()`))); }
  c.stop(); process.exit(0);
}
await runAll(all, [], undefined, "");
