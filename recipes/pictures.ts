
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`pictures ${colorScheme}`, () => {
    test.use({ colorScheme, deviceScaleFactor: 2 });
    for (const reason of ["not_loaded", "app_outdated", "not_saved"] as const) {
      test(`pictures of ${reason}`, async ({ page }, { project }) => {
        const { first, press, dialog } = await open(page, [], oneSite);
        await set(page, { signInRefusal: { refused: { _tag: "IntegrationUnavailable", reason } } });
        await first.click();
        await press("Connect").click();
        await expect(dialog).toHaveAccessibleDescription(/this integration|This integration/);
        await page.mouse.move(0, 0);
        await settle(page);
        await page.screenshot({ path: `${process.env["PICTURES"]}/${reason}-${colorScheme}-${project.name}.png`, animations: "disabled" });
      });
    }
  });
}
