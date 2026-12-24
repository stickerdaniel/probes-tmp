import sys
p=sys.argv[1]+'/e2e/fixture.ts'; s=open(p).read()
a='  page: async ({ page, ipc }, use) => {\n'; b='    await use(page);\n'
assert s.count(a)==1 and s.count(b)==1
s=s.replace(a,'''  page: async ({ page, ipc }, use, info) => {
    await page.addInitScript(() => {
      const now = performance.now.bind(performance);
      const next = window.requestAnimationFrame.bind(window);
      const seen = { frames: 0, gap: 0, changes: 0, from: now(), last: now() };
      const count = () => {
        const at = now();
        seen.frames += 1;
        seen.gap = Math.max(seen.gap, at - seen.last);
        seen.last = at;
        next(count);
      };
      next(count);
      new MutationObserver((records) => void (seen.changes += records.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
      Object.assign(window, { meter: () => ({ frames: seen.frames, gap: Math.round(Math.max(seen.gap, now() - seen.last)), changes: seen.changes, ms: Math.round(now() - seen.from) }) });
    });
''')
s=s.replace(b,b+'''    const meter = await Promise.race([page.evaluate(() => (window as unknown as { meter: () => unknown }).meter()).catch(() => null), new Promise((done) => setTimeout(() => done(null), 4_000))]);
    info.annotations.push({ type: "meter", description: JSON.stringify(meter) });
''')
open(p,'w').write(s)
