import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { clipScrollers, launch, newPage, visit } from "/work/tools/oracle/lib.mjs";
import { installTasks } from "/work/tools/oracle/tasks.mjs";
const { PNG } = createRequire("/oracle/package.json")("pngjs");
const src = readFileSync("/work/tools/oracle/pages.mjs", "utf8");
const take = (from, to) => src.slice(src.indexOf(from), src.indexOf(to));
const measure = take("function measure(", "function settled(");
const bodyOf = take("function bodyOf(", "function stale(");
const cases = JSON.parse(readFileSync(process.argv[2], "utf8"));
const out = process.argv[3];
const DPR = 2;
const SURFACES = [
  ["issue", "https://github.com/stickerdaniel/sosie-canary/issues/16", { id: 7429798165, surface: "comment" }],
  ["pull", "https://github.com/stickerdaniel/sosie-canary/pull/17", { id: 7429804194, surface: "comment" }],
  ["description", "https://github.com/stickerdaniel/sosie-canary/pull/17", { id: 6805170584, surface: "description" }],
];
const variants = (process.argv[4] ?? "light-390,light-800").split(",");
const browser = await launch();
for (const [name, url, target] of SURFACES) for (const variant of variants) {
  const [theme, width] = variant.split("-");
  const dir = `${out}/${name}-${variant}`;
  mkdirSync(dir, { recursive: true });
  const { context, page } = await newPage(browser, { width: +width, height: 900, dpr: DPR, theme });
  await visit(page, url);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(installTasks);
  await page.waitForTimeout(2000);
  await page.mouse.move(0, 0);
  await clipScrollers(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  for (const c of cases) {
    let done = false;
    for (let attempt = 0; attempt < 4 && !done; attempt++) {
      await page.evaluate(`(() => { ${bodyOf}; const b = bodyOf(${JSON.stringify(target)}); b.innerHTML = ${JSON.stringify(c.html)}; })()`);
      await page.waitForTimeout(400); await page.waitForFunction(() => [...document.querySelectorAll(".markdown-body img")].every((i) => i.complete));
      const read = () => page.evaluate(`(() => { ${measure}; return measure({ id: ${target.id}, surface: "${target.surface}", masks: ["clipboard-copy"], bodyOf: ${JSON.stringify(bodyOf)}.replace(/^/, "") }); })()`);
      const first = await read();
      const shot = PNG.sync.read(await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }));
      const last = await read();
      if (JSON.stringify(first.blocks) !== JSON.stringify(last.blocks)) continue;
      const box = last.box;
      const x = Math.round(box.x * DPR), y = Math.round(box.y * DPR);
      const w = Math.round((box.x + box.w) * DPR) - x, h = Math.round((box.y + box.h) * DPR) - y;
      const png = new PNG({ width: w, height: h });
      PNG.bitblt(shot, png, x, y, w, h, 0, 0);
      writeFileSync(`${dir}/${c.key}.png`, PNG.sync.write(png));
      const minus = await page.evaluate(`(() => { ${bodyOf}; const b = bodyOf(${JSON.stringify(target)}); const o = b.getBoundingClientRect(); const out = []; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) for (let i = 0; i < n.data.length; i++) if (n.data[i] === "\u2212") { n.parentElement.dataset.minus = "1"; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const q = r.getBoundingClientRect(); out.push({ tag: n.parentElement.tagName, x: q.x - o.x, y: q.y - o.y, w: q.width, h: q.height, size: getComputedStyle(n.parentElement).fontSize, weight: getComputedStyle(n.parentElement).fontWeight }); } return out; })()`);
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-minus]" });
      const fonts = [];
      for (const nodeId of nodeIds) fonts.push((await cdp.send("CSS.getPlatformFontsForNode", { nodeId })).fonts.map((f) => `${f.familyName}/${f.postScriptName}:${f.glyphCount}`));
      const { html, ...geo } = last;
      writeFileSync(`${dir}/${c.key}.json`, JSON.stringify({ key: c.key, variant, ...geo, minus, fonts }) + "\n");
      done = true;
    }
    if (!done) console.log(`unstable ${name}-${variant} ${c.key}`);
  }
  await context.close();
  console.log(`${name}-${variant} done`);
}
await browser.close();
