import { account, reread, sites } from "./accounts.ts";
import { expect, running, settle, test } from "./fixture.ts";
import { enroll } from "./accounts.ts";

for (const how of ["click", "enter", "space", "accessibility click"] as const)
  test(`FOCUS ${how}`, async ({ page, browserName }) => {
    await page.goto("/accounts");
    await enroll(page, [], { linkedin: sites.linkedin });
    await running(page);
    await page.locator("[data-slot=empty]").getByRole("button", { name: "Add account" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveAccessibleName("Opening LinkedIn");
    await expect.poll(() => page.evaluate(() => window.ownmcpShell.signIns.starts.length)).toBe(1);
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.ownmcpShell.moveSignIn({ state: "cancelled", by: "window" }));
    const cross = page.getByRole("button", { name: "Remove this row" });
    await expect(cross).toBeVisible();
    await reread(page);
    await settle(page);
    const held = () => page.evaluate(() => (document.activeElement === document.body ? "body" : `${document.activeElement?.tagName} ${document.activeElement?.textContent?.trim().slice(0, 30)}`));
    const before = await held();
    if (how === "click") await cross.click();
    if (how === "enter") await cross.press("Enter");
    if (how === "space") await cross.press("Space");
    if (how === "accessibility click") await cross.locator("svg").evaluate((icon) => icon.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await expect(cross).toHaveCount(0);
    await page.waitForTimeout(1500);
    const after = await held();
    await page.keyboard.press("Tab");
    const tab = await held();
    await page.keyboard.press("Alt+Tab");
    console.log(`FOCUS ${browserName} ${how}: before ${before}, after ${after}, Tab ${tab}, Alt+Tab ${await held()}`);
  });
