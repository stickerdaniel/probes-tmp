import path from "node:path";
import { running, settle, test } from "./fixture.ts";
import { both, prepare, stored } from "./storage.ts";

const place = (name: string) => path.join(process.env["CAPTURES"] ?? "target", `${name}.png`);

for (const colorScheme of ["light", "dark"] as const) {
  test(`Assistants, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/assistant/claude-desktop");
    await page.evaluate(() => {
      const access = window.ownmcpShell.access;
      const lost = { selector: "old-1", label: "Old account", integration: "old-site", state: "active" } as const;
      const entry = { kind: "account", account: "old-1", integration: "old-site", level: "read", exceptions: [] } as const;
      window.ownmcpShell.access = { ...access, accounts: [lost, ...access.accounts], grant: { ...access.grant, entries: [...access.grant.entries, entry] } };
    });
    await running(page);
    await page.waitForTimeout(500);
    await settle(page);
    await page.screenshot({ path: place(`assistants-${colorScheme}`) });
  });

  test(`Storage, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/settings/storage");
    await prepare(page, { shown: stored(both) });
    await page.evaluate(() => {
      const access = window.ownmcpShell.access;
      const { linkedin } = access.integrations;
      window.ownmcpShell.access = { ...access, integrations: linkedin === undefined ? {} : { linkedin } };
    });
    await running(page);
    await page.waitForTimeout(500);
    await settle(page);
    await page.screenshot({ path: place(`storage-${colorScheme}`) });
  });
}
