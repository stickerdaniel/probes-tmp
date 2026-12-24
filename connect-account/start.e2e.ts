import { expect, running, test } from "./fixture.ts";

const rounds = 15;
const middle = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

for (const path of ["/accounts", "/accounts/alex-morgan", "/settings", "/settings/storage", "/activity"]) {
  test(`start ${path}`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const shown: number[] = [];
    const read: number[] = [];
    const work: number[] = [];
    let first: string[] = [];
    let idle: string[] = [];
    for (let round = 0; round < rounds; round++) {
      const from = Date.now();
      await page.goto(path);
      await expect(page.locator("[data-location]")).toBeVisible();
      shown.push(Date.now() - from);
      const since = Date.now();
      await running(page);
      if (path !== "/activity") await expect.poll(() => page.evaluate(() => window.ownmcpShell.requests.length), { intervals: [10] }).toBeGreaterThan(0);
      read.push(Date.now() - since);
      work.push(await page.evaluate(() => performance.getEntriesByType("resource").length));
      if (round > 0) continue;
      await page.waitForTimeout(1_500);
      first = await page.evaluate(() => [...window.ownmcpShell.requests]);
      const changes = await page.evaluate(() => new Promise<number>((done) => {
        let seen = 0;
        new MutationObserver((records) => void (seen += records.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
        setTimeout(() => done(seen), 5_000);
      }));
      idle = [...(await page.evaluate(() => window.ownmcpShell.requests)).slice(first.length), `${changes} changes of the page`];
    }
    console.log(`START ${info.project.name} ${path}: shown ${middle(shown)} ms, first request ${middle(read)} ms, files ${middle(work)}, requests [${first.join(", ")}], 5 s idle [${idle.join(", ")}]`);
  });
}
