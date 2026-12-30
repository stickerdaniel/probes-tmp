import { S, runAll } from "./harness.ts";
const t = (x: number, y: number, size: number, extra = "") => `<text x=${x} y=${y} font-size=${size} fill=red ${extra}>${S}</text>`;
await runAll({
  inside: { html: `<svg width=500 height=250 viewBox="0 0 2000 1000">${t(200, 500, 80)}</svg>` },
  insideCut: { html: `<div style="margin-left:-300px"><svg width=700 height=250 viewBox="0 0 2800 1000">${t(700, 500, 130)}</svg></div>` },
  downVisible: { html: `<svg width=500 height=250 viewBox="0 0 2000 1000" style="overflow:visible">${t(2020, 500, 80)}</svg>` },
  axisLabel: { html: `<svg width=400 height=200 viewBox="0 0 800 400" style="overflow:visible;margin:40px"><rect width=800 height=400 fill="#ddf"/>${t(810, 200, 40)}</svg>` },
  anchorEnd: { html: `<svg width=400 height=200 viewBox="0 0 1600 800" style="overflow:visible;margin:40px 40px 40px 500px"><rect width=1600 height=800 fill="#ddf"/>${t(-20, 400, 80, "text-anchor=end")}</svg>` },
  groupScaled: { html: `<svg width=400 height=200 style="overflow:visible;margin:40px"><g transform="scale(.25)">${t(1700, 400, 80)}</g></svg>` },
  cssScaled: { html: `<div style="transform:scale(.5);transform-origin:0 0"><svg width=400 height=200 style="overflow:visible;margin:40px">${t(420, 100, 40)}</svg></div>` },
  unscaled: { html: `<svg width=400 height=200 style="overflow:visible;margin:40px">${t(420, 100, 20)}</svg>` },
  textLengthLabel: { html: `<svg width=100 height=60 style="overflow:visible;margin:40px">${t(110, 30, 14, "textLength=300")}</svg>` },
});
