import type { Page } from "@playwright/test";
import { account, enroll } from "./accounts.ts";
import { expect, running, settle, test } from "./fixture.ts";

const watch = (page: Page, selector: string) =>
  page.evaluate(async (selector) => {
    const element = [...document.querySelectorAll(selector)].find((found) => found.checkVisibility());
    if (element === undefined) return `nothing at ${selector}`;
    const what = new Map<string, number>();
    const observer = new MutationObserver((records) => {
      for (const { type, target, attributeName } of records) {
        const at = target instanceof Element ? target : target.parentElement;
        const key = `${type} ${at?.localName ?? "document"}${at?.getAttribute("data-slot") ? `[${at.getAttribute("data-slot")}]` : ""} ${attributeName ?? ""}`;
        what.set(key, (what.get(key) ?? 0) + 1);
      }
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const requests = window.ownmcpShell.requests.length;
    const box = () => JSON.stringify(element.getBoundingClientRect());
    let held = box();
    let frames = 0;
    let moves = 0;
    const from = performance.now();
    let focused = 0;
    while (performance.now() - from < 10_000) {
      await new Promise((done) => requestAnimationFrame(done));
      frames += 1;
      const at = box();
      if (at !== held) moves += 1;
      held = at;
      if (performance.now() - from > (focused + 1) * 2_000) {
        focused += 1;
        window.dispatchEvent(new Event("focus"));
      }
    }
    observer.disconnect();
    const sent = window.ownmcpShell.requests.slice(requests);
    const counts = [...new Set(sent)].map((tag) => `${tag} ${sent.filter((other) => other === tag).length}`);
    return `${Math.round(frames / 10)} frames/s, box moved ${moves}, changes ${[...what.values()].reduce((sum, count) => sum + count, 0)} [${[...what].map(([key, count]) => `${key} x${count}`).join("; ")}], gone ${!element.isConnected}, calls [${counts.join(", ")}]`;
  }, selector);

const alex = [account("linkedin-1", "alex-morgan", "linkedin", "signedOut")];
const inPage = "[data-location] button, [data-location] a, main a";

const scenes: ReadonlyArray<readonly [string, string, string, (page: Page) => Promise<unknown>]> = [
  ["list", "/accounts", inPage, async () => undefined],
  ["account", "/accounts/linkedin-1", inPage, async () => undefined],
  ["settings", "/settings", inPage, async () => undefined],
  ["storage", "/settings/storage", inPage, async () => undefined],
];

const start = async (page: Page, state: string) => {
  await page.evaluate(() => (window.ownmcpShell as { signInStartsElsewhere?: (target: object) => string }).signInStartsElsewhere?.({ integration: "linkedin", account: "linkedin-1" }));
  await page.evaluate((state) => (window.ownmcpShell as { moveSignIn?: (move: object) => void }).moveSignIn?.(state === "waiting" ? { state, finish: "close_window" } : { state }), state);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("[data-location]").getByRole("button", { name: "Continue" })).toBeVisible();
};

const signIns: typeof scenes = [
  ["list, hidden sign-in", "/accounts", "[data-part=step] button", (page) => start(page, "waiting")],
  ["account, hidden sign-in", "/accounts/linkedin-1", "[data-sign-in] button", (page) => start(page, "waiting")],
  ...["opening", "waiting", "checking"].map((state) => [`dialog ${state}`, "/accounts", "[role=dialog] [data-slot=dialog-footer] button", async (page: Page) => {
    await start(page, state);
    await page.locator("[data-location]").getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }] as const),
];

for (const [name, path, selector, prepare] of process.env["SIGN_IN"] === "1" ? [...scenes, ...signIns] : scenes) {
  test(`idle ${name}`, async ({ page }, info) => {
    await page.goto(path);
    await enroll(page, alex);
    await running(page);
    await page.waitForTimeout(1_000);
    await prepare(page);
    await settle(page);
    console.log(`IDLE ${info.project.name} ${name}: ${await watch(page, selector)}`);
  });
}
