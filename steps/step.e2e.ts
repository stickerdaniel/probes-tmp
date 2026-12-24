import type { Page } from "@playwright/test";
import { account, enroll, set } from "./accounts.ts";
import { expect, running, settle, test } from "./fixture.ts";

type Timed = { readonly event: number; readonly text: number; readonly frame: number };

const people = (state: "active" | "disconnected") => [account("linkedin-1", "alex-morgan", "linkedin", state), account("linkedin-2", "sam-lee", "linkedin", "paused")];

const watch = (page: Page, event: "click" | "focus", text: string) =>
  page.evaluate(
    ({ event, text }) => {
      const timed: { event?: number; text?: number; frame?: number } = {};
      Object.assign(window, { timed });
      window.addEventListener(
        event,
        (caught) => {
          if (event === "click" || !caught.isTrusted) timed.event ??= performance.now();
        },
        true,
      );
      const observer = new MutationObserver(() => {
        if (document.querySelector("[data-location] [data-slot=badge]")?.textContent !== text) return;
        timed.text = performance.now();
        observer.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => (timed.frame = performance.now())));
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    },
    { event, text },
  );

const inside = async (page: Page) => {
  await page.waitForFunction(() => (window as unknown as { readonly timed: Partial<Timed> }).timed.frame !== undefined);
  const { event, text, frame } = await page.evaluate(() => (window as unknown as { readonly timed: Timed }).timed);
  return { text: text - event, frame: frame - event };
};

const taken = async (work: () => Promise<unknown>) => {
  const start = performance.now();
  await work();
  return performance.now() - start;
};

for (let round = 0; round < 30; round += 1) {
  test(`one plain step ${round}`, async ({ page, browserName }) => {
    const badge = page.locator("[data-location] [data-slot=badge]");
    const opened = await taken(async () => {
      await page.goto("/accounts/linkedin-1");
      await enroll(page, people("active"));
      await running(page);
      await expect(badge).toHaveText("Connected");
    });
    const frames = await page.evaluate(async () => {
      const start = performance.now();
      for (let count = 0; count < 30; count += 1) await new Promise((done) => requestAnimationFrame(done));
      return (performance.now() - start) / 30;
    });
    const settled = await taken(() => settle(page));

    await watch(page, "focus", "Disconnected");
    await enroll(page, people("disconnected"));
    const list = await taken(async () => {
      await page.evaluate(() => void window.dispatchEvent(new Event("focus")));
      await expect(badge).toHaveText("Disconnected");
    });
    const listInside = await inside(page);

    await enroll(page, people("active"));
    await page.evaluate(() => void window.dispatchEvent(new Event("focus")));
    await expect(badge).toHaveText("Connected");
    await set(page, { holding: ["account disconnect"] });
    const menu = await taken(() => page.getByRole("button", { name: "More", exact: true }).click());
    const dialog = await taken(async () => {
      await page.getByRole("menuitem", { name: "Delete data on this device", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    });
    await watch(page, "click", "Removing");
    const confirm = await taken(async () => {
      await page.getByRole("dialog").getByRole("button", { name: "Remove and delete data", exact: true }).click();
      await expect(badge).toHaveText("Removing");
    });
    const confirmInside = await inside(page);

    console.log(`STEP ${JSON.stringify({ browserName, round, opened, frames, settled, menu, dialog, list, listText: listInside.text, listFrame: listInside.frame, confirm, confirmText: confirmInside.text, confirmFrame: confirmInside.frame })}`);
  });
}
