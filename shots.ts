import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";

const [app = ".", label = "after", folder = "."] = process.argv.slice(2);

const inApp = (file: string) => pathToFileURL(path.resolve(app, file)).href;

const { chromium } = await import(inApp("node_modules/@playwright/test/index.mjs"));
const { bundled } = await import(inApp("e2e/fixture.ts"));
const icons = await import(inApp("src/effect/ui/icons.ts"));

type IconData = { readonly nodes: ReadonlyArray<readonly [string, Readonly<Record<string, string>>]> };

const drawing = ({ nodes }: IconData) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${nodes.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(" ")}/>`).join("")}</svg>`;

const linkedin = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>';

const sites = [
  ["linkedin", "LinkedIn", linkedin],
  ["whatsapp", "WhatsApp", drawing(icons.MessageCircleIcon)],
] as const;

const accounts = sites.map(([integration, name]) => ({ selector: `${integration}-1`, label: `alex-morgan ${name}`, integration, state: "active" }));

const now = Date.now();

const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

const day = 24 * 60;

const profile = (id: string, change: object = {}) => ({ id, programs: [id], desktopControl: true, ...change });

const used = (minutes: number) => ({ usedAt: ago(minutes), answeredAt: ago(minutes) });

const found = (...clients: ReadonlyArray<string>) => clients.map((client) => ({ client, status: "found", signal: "executable" }));

const valid = (client: string, name = client) => ({ client, registration: { state: "valid", profile: name } });

const step = {
  kind: "add",
  key: "mcpServers.ownmcp",
  command: ["claude", "mcp", "add", "--transport", "stdio", "--scope", "user", "ownmcp", "--", "/opt/OwnMCP/ownmcp-stdio", "--client-profile", "claude-code", "--installation", "k3v7q2xmf5t6w4ry2n7bd5hjza"],
  after: "Quit Claude Code, then start it again.",
};

const moved = (client: string) => ({ client, registration: { state: "other_installation", profile: client, step } });

const applied = { state: "applied", receipt: "0190f3a0-0000-7000-8000-000000000001", destination: "/home/alex/.claude.json", readiness: "unverified", next: step.after };

const grants = Object.fromEntries(["claude-code", "codex-cli"].map((name) => [name, { principal: { entry: "stdio", profile: name }, selection: { kind: "allAccounts", defaultLevel: "read" }, newTools: "level", known: [], entries: [] }]));

const codex = { profiles: [profile("codex-cli", used(day))], setup: [valid("codex-cli")] };

const both = { profiles: [profile("claude-code"), ...codex.profiles], setup: [valid("claude-code"), ...codex.setup] };

const all = found("claude-code", "codex-cli", "claude-desktop", "grok-terminal");

type State = Readonly<Record<string, unknown>>;

const change = async (page: Page, state: State) => {
  await page.evaluate((state) => void Object.assign(window.ownmcpShell, state), state);
  await page.evaluate(() => void window.dispatchEvent(new Event("focus")));
};

const dialog = (page: Page) => page.getByRole("dialog");

const open = (page: Page) => page.getByRole("button", { name: "Connect assistant", exact: true }).click();

const named = (page: Page, name: string) => page.waitForFunction((name) => document.querySelector("[role=dialog] h2")?.textContent === name, name);

const connect = async (page: Page, name = "Claude Code") => {
  await open(page);
  await dialog(page).getByRole("button", { name: `Connect ${name}`, exact: true }).click();
};

const added = async (page: Page) => {
  await connect(page);
  await named(page, "Added to Claude Code");
  await change(page, both);
};

const asking = {
  profiles: [profile("claude-code", { programs: ["claude-code", "codex-cli"], disconnected: true })],
  setup: [valid("claude-code"), valid("codex-cli", "claude-code")],
  connects: { refused: { _tag: "InputInvalid", details: [{ origin: "core", text: "This profile is disconnected." }], paths: ["/others"], profile: { id: "claude-code", returning: ["codex-cli"], unread: [] } } },
};

const asked = async (page: Page) => (await connect(page), await named(page, "Connect Claude Code and Codex?"));

type Scene = { readonly state: State; readonly at?: string; readonly shown?: string; readonly go?: (page: Page) => Promise<unknown> };

const scenes: Readonly<Record<string, Scene>> = {
  "1-empty": { state: { profiles: [] } },
  "2-list": { state: { ...codex, profiles: [profile("claude-code", used(2)), ...codex.profiles], setup: [valid("claude-code"), ...codex.setup] }, shown: "Codex" },
  "3-choose": { state: { profiles: [] }, go: async (page) => (await open(page), await named(page, "Connect an assistant"), await dialog(page).getByText("Grok Build").waitFor()) },
  "4-connecting": { state: { ...codex, holding: ["client connect"] }, shown: "Codex", go: async (page) => (await connect(page), await dialog(page).getByText("Connecting", { exact: true }).waitFor()) },
  "5-added": { state: { ...codex, connects: applied }, shown: "Codex", go: async (page) => (await added(page), await page.locator("[data-location]").getByText("Waiting for Claude Code to reopen").waitFor()) },
  "6-read": { state: { ...codex, connects: applied }, shown: "Codex", go: async (page) => (await added(page), await change(page, { profiles: [profile("claude-code", used(0)), ...codex.profiles] }), await named(page, "Claude Code is connected")) },
  "7-step": { state: { ...codex, connects: { state: "client_managed", destination: "/home/alex/.claude.json", reason: "existing_file", step } }, shown: "Codex", go: async (page) => (await connect(page), await dialog(page).getByRole("button", { name: "Show the text" }).click()) },
  "8-ask-first-second": { state: asking, shown: "Claude Code", go: (page) => asked(page) },
  "8-ask": { state: asking, shown: "Claude Code", go: async (page) => (await asked(page), await dialog(page).locator("button[aria-disabled=true]").waitFor({ state: "detached" })) },
  "9-changed-by-hand": { state: { ...codex, connects: { refused: { _tag: "ClientRegistrationChanged" } } }, shown: "Codex", go: async (page) => (await connect(page), await dialog(page).getByRole("alert").waitFor()) },
  "10-other-installation": { state: { profiles: [profile("claude-code", used(8 * day)), ...codex.profiles], setup: [moved("claude-code"), ...codex.setup] }, shown: "Codex" },
  "11-other-installation-page": { state: { profiles: [profile("claude-code", used(8 * day)), ...codex.profiles], setup: [moved("claude-code"), ...codex.setup] }, at: "/assistant/claude-code", shown: "Claude Code" },
  "12-disconnected-page": { state: { profiles: [profile("claude-code", { ...used(8 * day), disconnected: true })], setup: [valid("claude-code")] }, at: "/assistant/claude-code", shown: "Claude Code" },
};

const ipc = await bundled(new URL(inApp("e2e/ipc.ts")));
const browser = await chromium.launch();

const views = [[1120, "light"], [1120, "dark"], [390, "light"]] as const;

for (const [name, { state, at = "/assistants", shown = null, go }] of Object.entries(scenes)) {
  if (label === "before" && go !== undefined) continue;
  await Promise.all(
    views.map(async ([width, colorScheme]) => {
      const page = await browser.newPage({ viewport: { width, height: 720 }, colorScheme, deviceScaleFactor: 2 });
      page.setDefaultTimeout(15_000);
      await page.addInitScript({ content: ipc });
      await page.goto(`http://localhost:4173${at}`);
      await page.evaluate(
        ({ state, grants, accounts, integrations }) => {
          const shell = window.ownmcpShell;
          Object.assign(shell, { found: [], grants, access: { ...shell.access, accounts, integrations }, answering: true }, state);
          shell.phase({ phase: "running", since: Date.now(), episode: 1, version: "0.1.0" });
        },
        { state: { found: all, ...state }, grants, accounts, integrations: Object.fromEntries(sites.map(([slug, label, logo]) => [slug, { label, logo, actions: [] }])) },
      );
      const file = `${folder}/${name}-${width}-${colorScheme}-${label}.png`;
      try {
        await (shown === null ? page.locator("[data-location]").getByText(/assistant/i) : page.locator("[data-location]").getByText(shown, { exact: true })).first().waitFor();
        await go?.(page);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(400);
      } catch (error) {
        console.log(`FAILED ${file}: ${String(error).split("\n")[0]}`);
      }
      await page.screenshot({ path: file });
      await page.close();
    }),
  );
}

await browser.close();
