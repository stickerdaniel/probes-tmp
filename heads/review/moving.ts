import { S, session, decode, redPixels, Effect, maskedPicture, areasOver } from "./harness.ts";
const s = `<b class=r id=k style="display:inline-block">${S}</b>`;
const cases: any = {
  shake: { html: `<style>@keyframes sh{50%{transform:translateX(60px)}}.go{animation:sh .3s 1}</style><p>${s}</p>` },
  nudge: { html: `<style>@keyframes nu{0%,70%,100%{transform:none}85%{transform:translateY(40px)}}#k{animation:nu 1.5s infinite}</style><p style="margin:60px">${s}</p>` },
  pulse: { html: `<style>@keyframes pu{0%,100%{transform:none}50%{transform:scale(1.4)}}#k{animation:pu 1.2s infinite}</style><p style="margin:100px">${s}</p>` },
  reveal: { html: `<style>@keyframes re{0%,79%{display:none}80%,100%{display:inline-block}}#k{animation:re 1s infinite step-end}</style><p style="margin:60px">x ${s}</p>` },
  jsSwing: { html: `<p style="margin:60px">${s}</p><script>let n=0;setInterval(()=>{k.style.marginTop=(n++%5===4?80:0)+"px"},200)</script>` },
  scroller: { html: `<div id=d style="height:120px;overflow:auto;scroll-behavior:smooth"><div style="height:40px"></div>${s}<div style="height:900px"></div></div>` },
  still: { html: `<p>${s}</p>` },
};
const c = await session(cases);
const verdict = async (first: any, data: string, second: any) => {
  if (first._tag === "Failure" || second._tag === "Failure") return "refused"; const areas = areasOver(first.success, second.success); if (!areas) return "refused";
  const m: any = await Effect.runPromise(maskedPicture(data, first.success.view, areas)); return redPixels(decode(Buffer.from(m.png).toString("base64"))).n;
};
for (const [name, begin, pause] of [["shake", `k.classList.add("go")`, 90], ["scroller", `d.scrollTop=60`, 90]] as const) {
  await c.go(name); const first = await c.read(); const w = c.tab.ev(begin); await w; await Bun.sleep(pause); const data = await c.shoot(first.success.view); if (name === "scroller") await c.tab.ev("d.scrollTo({top:0,behavior:'instant'})"); await Bun.sleep(500); const second = await c.read(); console.log("latched", name, await verdict(first, data, second));
}
const until = Date.now() + 42_000; const names = (process.argv[2] ?? "still,nudge,pulse,reveal,jsSwing").split(",");
for (const [i, name] of names.entries()) { await c.go(name); const end = until - ((names.length - 1 - i) * 42_000) / names.length; const got: any = { open: 0, masked: 0, refused: 0 }; const sizes: number[] = [];
  while (Date.now() < end) { const f = await c.read(); if (f._tag === "Failure") { got.refused++; continue; } const d = await c.shoot(f.success.view); const v = await verdict(f, d, await c.read()); if (v === "refused") got.refused++; else if (v) { got.open++; sizes.push(v as number); } else got.masked++; await Bun.sleep(Math.random() * 60); }
  console.log("natural", name, JSON.stringify(got), sizes.join(",")); }
c.stop(); process.exit(0);
