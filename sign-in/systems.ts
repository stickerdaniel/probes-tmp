import type { Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, refusedAs, test } from "../fixture.ts";

const agents = { darwin: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)", other: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)" };
const mac = process.platform === "darwin";

test.use({ chrome: true, userAgent: mac ? agents.darwin : agents.other });

test.setTimeout(240_000);

const seen = (what: string, value: unknown) => console.log(`SEEN ${process.platform} ${what}: ${JSON.stringify(value)}`);

const view = (page: Page) => {
  const dialog = page.getByRole("dialog");
  const row = page.locator("[data-location]").getByRole("listitem");
  return {
    dialog,
    row,
    badge: row.locator("[data-slot=badge]"),
    press: (name: string) => dialog.locator("[data-slot=dialog-footer]").getByRole("button", { name, exact: true }).click(),
    opens: () => expect(dialog).toHaveAccessibleName("Finish signing in to Fixture site", { timeout: 60_000 }),
  };
};

const cli = fileURLToPath(new URL("../../../../engine/test/sign-in-command.ts", import.meta.url));

const commandLineAt = (endpoint: string) => (...args: ReadonlyArray<string>) => {
  const { stdout, stderr, status } = spawnSync("bun", [cli, endpoint, "account", "connect", ...args, "--json"], { encoding: "utf8", timeout: 60_000 });
  if (status !== 0) throw new Error(`The command ended with ${status}: ${stdout}${stderr}`);
  return JSON.parse(stdout);
};

const looksAgain = (page: Page) => page.evaluate(() => void window.dispatchEvent(new Event("focus")));

test("an attempt of the command line shows in the app without a dialog, and so does its end", async ({ page, engine, assistant }) => {
  const { dialog, row, badge } = view(page);
  const line = commandLineAt(engine.endpoint());
  const until = (attempt: string, ...states: ReadonlyArray<string>) => {
    for (let known = "opening"; ; ) {
      const { state, ...rest } = line("--form", "follow", "--attempt", attempt, "--state", known);
      if (states.includes(state)) return { state, ...rest };
      if (state !== "opening" && state !== "waiting" && state !== "checking") throw new Error(`The attempt ended as ${state}.`);
      known = state;
    }
  };
  await page.goto("/accounts");
  await expect(page.getByRole("button", { name: "Add account", exact: true })).toBeVisible();

  const first = line("--integration", "site");
  await looksAgain(page);
  await expect(badge).toHaveText("Signing in");
  await expect(row).toContainText("New account");
  await expect(dialog).toHaveCount(0);
  seen("the window of the command line", until(first.attempt, "waiting"));
  await engine.signsIn("nobody");
  const cancelled = until(first.attempt, "cancelled");
  seen("the end without a sign-in", cancelled);
  expect(cancelled).toMatchObject({ state: "cancelled", by: "window" });
  await expect(row).toContainText("The browser window closed before you were signed in.");
  await expect(badge).toHaveText("Not connected");
  await expect(dialog).toHaveCount(0);

  const second = line("--integration", "site");
  await looksAgain(page);
  await expect(badge).toHaveText("Signing in");
  until(second.attempt, "waiting");
  await engine.signsIn("a");
  const connected = until(second.attempt, "connected");
  seen("the end with a sign-in", connected.state);
  await expect(badge).toHaveText("Connected");
  await expect(row).toHaveCount(1);
  await expect(dialog).toHaveCount(0);
  expect(await assistant.call("whoami", { account: connected.account })).toMatchObject({ structuredContent: { id: "a" } });
});

for (const [name, asksBefore] of [
  ["calls beside the window of a repair answer on macOS alone, as soon as the person is signed in", false],
  ["calls beside the window of a repair after a call that met the sign-out", true],
] as const) {
  test(name, async ({ page, engine, assistant }) => {
    const { dialog, row, badge, press, opens } = view(page);
    await page.goto("/accounts");
    await page.getByRole("button", { name: "Add account", exact: true }).click();
    await press("Connect");
    await opens();
    await engine.signsIn("a");
    await expect(badge).toHaveText("Connected", { timeout: 60_000 });
    const { accounts } = await engine.ask("account list", {});
    const account = accounts[0]?.selector ?? "";
    const whoami = async () => {
      const { structuredContent, _meta } = await assistant.call("whoami", { account });
      return structuredContent ?? _meta;
    };
    expect(await whoami()).toMatchObject({ id: "a" });
    await engine.signsOut();
    await row.locator("[data-part=more]").getByRole("button").click();
    await page.getByRole("menuitem", { name: "Sign in again" }).click();
    await press("Sign in");
    await opens();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    const text = await row.innerText();
    const sentence = "Assistants and apps cannot reach Fixture site until the sign-in is done.";
    seen(`${asksBefore ? "B" : "A"} the row`, text);
    if (mac) expect(text).not.toContain(sentence);
    else expect(text).toContain(sentence);
    if (asksBefore) seen("B a call before the person signs in", await whoami());
    await engine.tells("signs");
    const beside = await whoami();
    seen(`${asksBefore ? "B" : "A"} a call after the person signed in, with the window open`, beside);
    seen(`${asksBefore ? "B" : "A"} the state meanwhile`, (await engine.ask("account list", {})).accounts.map(({ state }) => state));
    if (!asksBefore) expect(beside).toMatchObject(mac ? { id: "a" } : refusedAs("SessionUnavailable")._meta);
    await engine.tells("closes");
    await expect(badge).toHaveText("Connected", { timeout: 60_000 });
    await expect(row.locator("[data-slot=sign-in-about]")).toHaveCount(0);
    expect(await whoami()).toMatchObject({ id: "a" });
  });
}
