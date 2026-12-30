import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";

const [setup, repository, layout, fault = "none", part = "whole"] = process.argv.slice(2);
const { chromium } = createRequire(path.join(repository, "apps", "desktop", "package.json"))("@playwright/test");

const { LOCALAPPDATA: local, APPDATA: roaming, RUNNER_TEMP: temp } = process.env;
const installed = path.join(local, "OwnMCP");
const program = (name) => path.join(installed, name);
const bundle = path.join(local, "dev.ownmcp.desktop", "claude", "OwnMCP.mcpb");
const notes = path.join(local, "claude-stand-in", "opened.txt");
const settings = path.join(roaming, "Claude", "claude_desktop_config.json");
const extension = path.join(roaming, "Claude", "Claude Extensions", "local.mcpb.ownmcp.ownmcp");
const places = {
  exe: { from: "Claude 20.3155.1, setup program, 2026-12-26", program: path.join(local, "AnthropicClaude", "claude.exe") },
  msix: { from: "Claude 19.39161.7, MSIX, probes-tmp run 51888464992", program: path.join(local, "Microsoft", "WindowsApps", "Claude_pzs8sxrjxfjjc", "claude-desktop.exe"), folder: path.join(local, "Packages", "Claude_pzs8sxrjxfjjc") },
}[layout];
const pictures = path.join(temp, "pictures");
console.log(`places of ${places.from}`);

const theirs = `${JSON.stringify({ preferences: { menuBarEnabled: true }, mcpServers: { other: { command: "C:\\their tools\\other.exe", args: ["--a", "b c"] } } }, null, 2)}\r\n`;

const check = (what, held, seen) => {
  if (!held) throw new Error(`${what}. Seen: ${typeof seen === "string" ? seen : JSON.stringify(seen)}`);
  console.log(`  ok: ${what}`);
};

const until = async (what, look, limit = 60_000) => {
  let seen;
  for (const end = Date.now() + limit; Date.now() < end; await sleep(500)) {
    seen = await look();
    if (seen) return seen;
  }
  throw new Error(`${what} did not come within ${limit / 1000} s`);
};

const held = [];
const lock = async (file) => {
  const script = `$f=[IO.File]::Open('${file}','Open','Read','None'); 'locked'; [Console]::In.ReadLine(); $f.Close()`;
  const child = spawn("powershell.exe", ["-NoProfile", "-Command", script], { stdio: ["pipe", "pipe", "inherit"] });
  held.push(child);
  await new Promise((resolve) => child.stdout.once("data", resolve));
};

const ran = (file, args, limit = 60_000) => {
  const { status, stdout, stderr } = spawnSync(file, args, { encoding: "utf8", timeout: limit });
  return { status, stdout: String(stdout), stderr: String(stderr).slice(-400) };
};
const cli = (...args) => ran(program("ownmcp.exe"), [...args, "--json"]);

const registry = (key) => ran("reg.exe", ["query", key, "/s"]).stdout;
const claudeState = () => ({
  settings: fs.readFileSync(settings, "utf8"),
  registry: createHash("sha256").update(["HKCU\\Software\\Classes\\claude", "HKCU\\Software\\Classes\\.mcpb", "HKCU\\Software\\Classes\\.dxt"].map(registry).join("\n")).digest("hex"),
  program: createHash("sha256").update(fs.readFileSync(places.program)).digest("hex"),
});
const untouched = (when) => {
  const now = claudeState();
  check(`${when}: Claude's settings file, its registry entries and its program are the same as before`, JSON.stringify(now) === JSON.stringify(before), now);
};

const meta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": { name: "claude-ai", version: "0.1.0" },
  "io.modelcontextprotocol/clientCapabilities": {},
};
const assistant = ({ command, args }) => {
  const child = spawn(command, args, { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let sent = 0;
  const request = async (method, params = {}) => {
    const id = ++sent;
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } })}\n`);
    for (;;) {
      const next = await Promise.race([lines.next(), sleep(60_000, { done: true })]);
      if (next.done) return { error: { message: "no answer" } };
      if (!next.value.startsWith("{")) continue;
      const reply = JSON.parse(next.value);
      if (reply.id === id) return reply;
    }
  };
  return { request, end: () => child.kill() };
};
const reads = async (launch) => {
  const client = assistant(launch);
  try {
    await client.request("server/discover");
    const { result } = await client.request("tools/list");
    const names = (result?.tools ?? []).map(({ name }) => name);
    const name = names.find((each) => each.endsWith("list_conversations")) ?? "fixture_site_list_conversations";
    const reply = JSON.stringify(await client.request("tools/call", { name, arguments: {} }));
    console.log(`  ${names.length} tools, ${name}: ${reply.slice(0, 300)}`);
    return { tools: names.length, read: reply.includes("Pat and Ada") || reply.includes('"title"') };
  } finally {
    client.end();
  }
};

const profile = () => JSON.parse(cli("client", "list").stdout).profiles.find(({ id }) => id === "claude-desktop");

let shell;
let browser;
let page;
let before;
let launch;

const dialog = () => page.getByRole("dialog");
const press = (name) => dialog().locator("[data-slot=dialog-footer]").getByRole("button", { name, exact: true }).click();
const titled = (words, limit = 60_000) =>
  until(`The dialog "${words}"`, async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    return dialog().filter({ has: page.getByRole("heading", { name: words, exact: true }) }).count();
  }, limit);
const section = (name) => page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name, exact: true }).click();

const reopen = async () => {
  shell = spawn(program("ownmcp-desktop.exe"), [], { stdio: "ignore" });
  browser = await until("The window of OwnMCP", () => chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => undefined), 90_000);
  page = await until("The page of OwnMCP", () => browser.contexts().flatMap((context) => context.pages()).find((each) => each.url().includes("tauri.localhost")));
};
const signInAgain = async () => {
  await section("Accounts");
  await page.getByText("Sign in again", { exact: true }).first().click({ timeout: 30_000 });
  await page.screenshot({ path: path.join(pictures, "sign-in-again.png"), timeout: 5_000 }).catch(() => undefined);
  await dialog().locator("[data-slot=dialog-footer]").getByRole("button", { name: /^(Sign in|Sign in again|Connect)$/ }).click({ timeout: 5_000 }).catch(() => undefined);
  await until("The signed-in account", async () => (await reads(launch)).read, 90_000);
};
const startEntry = () => ran("reg.exe", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", "/v", "OwnMCP"]);
const running = () => ran("tasklist.exe", ["/NH"]).stdout.split("\n").filter((line) => line.startsWith("ownmcp")).map((line) => line.split(" ")[0]);

const steps = {
  setup: async () => {
    const { status, stderr } = ran(setup, ["/S"], 300_000);
    check("the setup ends with 0", status === 0, stderr);
    if (fault === "setup") fs.rmSync(program("ownmcp-stdio.exe"));
    const files = ["ownmcp-desktop.exe", "ownmcp-engine.exe", "ownmcp.exe", "ownmcp-stdio.exe", "uninstall.exe"];
    check("every program is there", files.every((name) => fs.existsSync(program(name))), fs.readdirSync(installed));
  },
  start: async () => {
    if (fault === "start") fs.copyFileSync(path.join(process.env.SystemRoot, "System32", "where.exe"), program("ownmcp-engine.exe"));
    shell = spawn(program("ownmcp-desktop.exe"), [], { stdio: ["ignore", "ignore", "pipe"] });
    createInterface({ input: shell.stderr }).on("line", (line) => console.log(`  app: ${line}`));
    browser = await until("The window of OwnMCP", () => chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => undefined), 90_000);
    page = await until("The page of OwnMCP", () => browser.contexts().flatMap((context) => context.pages()).find((each) => each.url().includes("tauri.localhost")));
    await page.getByText("Add your first account").first().waitFor({ timeout: 60_000 });
    check("the command answers", cli("status", "show").status === 0, "");
  },
  account: async () => {
    if (fault === "account") for (const root of ["C:\\Program Files\\Google\\Chrome", "C:\\Program Files (x86)\\Google\\Chrome"]) if (fs.existsSync(root)) fs.renameSync(root, `${root}-away`);
    await page.getByRole("button", { name: "Add account", exact: true }).click();
    await press("Connect");
    const connected = () => cli("account", "list").stdout.includes('"active"');
    await until("The signed-in account", connected, 60_000);
    await page.getByRole("listitem").filter({ hasText: "Connected" }).first().waitFor({ timeout: 30_000 });
  },
  connect: async () => {
    if (fault === "connect") fs.renameSync(places.program, `${places.program}.away`);
    await section("Assistants");
    await page.getByRole("button", { name: "Connect assistant" }).click();
    await dialog().getByRole("button", { name: "Connect Claude", exact: true }).click({ timeout: 30_000 });
    await titled("Install OwnMCP in Claude");
    const opened = await until("The start of the program in Claude's place", () => fs.existsSync(notes) && fs.readFileSync(notes, "utf8"), 20_000);
    if (fault === "settings") fs.writeFileSync(settings, theirs.replace("b c", "b"));
    const lines = opened.trim().split("\n");
    check("OwnMCP opened Claude once, with its own file and nothing else", lines.length === 1 && lines[0].trim() === `"${places.program}" "${bundle}"`, lines);
    check("the file for Claude is there", fs.existsSync(bundle), bundle);
    untouched("after Connect");
  },
  use: async () => {
    const next = path.join(temp, "unpacked");
    fs.mkdirSync(next, { recursive: true });
    execFileSync(path.join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", bundle, "-C", next]);
    fs.mkdirSync(path.dirname(extension), { recursive: true });
    fs.cpSync(next, extension, { recursive: true });
    const manifest = JSON.parse(fs.readFileSync(path.join(extension, "manifest.json"), "utf8"));
    launch = manifest.server.mcp_config;
    console.log(`  ${JSON.stringify(manifest)}`);
    if (fault === "use") launch = { ...launch, args: launch.args.map((arg) => (arg === "claude-desktop" ? "somebody-else" : arg)) };
    const seen = await reads(launch);
    check("a program that starts the file as Claude does gets the tools and a conversation", seen.tools > 0 && seen.read, seen);
    await titled("Claude is connected", 30_000);
    check("OwnMCP has the time of the read", profile()?.answeredAt !== undefined, profile());
    await press("Done");
  },
  closed: async () => {
    launch = JSON.parse(fs.readFileSync(path.join(extension, "manifest.json"), "utf8")).server.mcp_config;
    console.log(`  running before the question: ${running().join(", ") || "nothing"}`);
    const seen = await reads(launch);
    console.log(`  running after the question: ${running().join(", ") || "nothing"}`);
    check("the assistant gets the tools with OwnMCP closed", seen.tools > 0, seen);
  },
  login: async () => {
    check("no start entry before the switch", startEntry().status !== 0, startEntry());
    await reopen();
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.locator("#autostart").click();
    await until("The start entry", () => startEntry().status === 0, 20_000);
    console.log(`  ${startEntry().stdout.trim()}`);
  },
  restarted: async () => {
    await until("The engine after the restart", () => running().includes("ownmcp-engine.exe"), 120_000);
    check("OwnMCP started by itself", running().includes("ownmcp-desktop.exe"), running());
    check("the command answers", cli("status", "show").status === 0, "");
    launch = JSON.parse(fs.readFileSync(path.join(extension, "manifest.json"), "utf8")).server.mcp_config;
    check("Claude is still connected", profile()?.answeredAt !== undefined && profile().disconnected !== true, profile());
    const seen = await reads(launch);
    check("the same program still gets the tools", seen.tools > 0, seen);
  },
  again: async () => {
    await reopen();
    launch = JSON.parse(fs.readFileSync(path.join(extension, "manifest.json"), "utf8")).server.mcp_config;
    const { answeredAt } = profile();
    if (!(await reads(launch)).read) await signInAgain();
    const seen = await reads(launch);
    check("the same program gets a conversation again", seen.tools > 0 && seen.read, seen);
    check("OwnMCP has a newer read", profile().answeredAt > answeredAt, profile());
    await section("Assistants");
  },
  kept: async () => {
    launch = JSON.parse(fs.readFileSync(path.join(extension, "manifest.json"), "utf8")).server.mcp_config;
    await reopen();
    await section("Accounts");
    await page.getByText("Test site 1").first().waitFor({ timeout: 60_000 });
    const { answeredAt, disconnected } = profile();
    check("the account and the disconnected assistant are still there", answeredAt !== undefined && disconnected === true, profile());
    check("no start entry came back", startEntry().status !== 0, startEntry());
    check("the program is connected to nothing", (await reads(launch)).tools === 0, "");
  },
  disconnect: async () => {
    if (fault === "disconnect") await lock(bundle);
    await page.locator("[data-location]").getByRole("listitem").getByRole("link").first().click();
    await page.getByRole("button", { name: "Disconnect", exact: true }).click();
    await titled("Disconnect Claude?");
    await press("Disconnect");
    await titled("Claude is disconnected", 90_000);
    const words = await dialog().innerText();
    check("OwnMCP names the extension that is left in Claude", words.includes("The extension OwnMCP in Claude."), words);
    check("the file for Claude is gone", !fs.existsSync(bundle), bundle);
    const { answeredAt } = profile();
    const seen = await reads(launch);
    check("the same question brings no conversation", !seen.read, seen);
    check("OwnMCP has no newer read", profile().answeredAt === answeredAt && profile().disconnected === true, profile());
    untouched("after Disconnect");
  },
  remove: async () => {
    if (fault === "remove") await lock(program("repair.txt"));
    await browser.close().catch(() => undefined);
    for (const name of ["ownmcp-desktop.exe", "ownmcp-stdio.exe", "ownmcp-engine.exe"]) ran("taskkill.exe", ["/F", "/T", "/IM", name]);
    const { status, stderr } = ran(program("uninstall.exe"), ["/S"], 300_000);
    check("the removal ends with 0", status === 0, stderr);
    await until("The empty folder of the program", () => !fs.existsSync(installed), 60_000);
    await until("The end of the start entry", () => startEntry().status !== 0, 20_000);
    untouched("after the removal");
  },
};

const state = path.join(temp, "before.json");
fs.mkdirSync(pictures, { recursive: true });
if (["second", "third", "closed", "login", "reinstalled"].includes(part)) before = JSON.parse(fs.readFileSync(state, "utf8"));
else {
  fs.mkdirSync(path.dirname(places.program), { recursive: true });
  fs.copyFileSync(path.join(temp, "stand-in.exe"), places.program);
  if (places.folder !== undefined) fs.mkdirSync(places.folder, { recursive: true });
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, theirs);
  before = claudeState();
  fs.writeFileSync(state, JSON.stringify(before));
}
const parts = { whole: ["setup", "start", "account", "connect", "use", "disconnect", "remove"], first: ["setup", "start", "account", "connect", "use"], closed: ["closed"], login: ["login"], second: ["restarted", "again", "disconnect", "remove"], reinstalled: ["setup", "kept", "remove"], third: ["again", "disconnect", "remove"] };

let red;
for (const [at, name] of parts[part].entries()) {
  const start = Date.now();
  console.log(`${name}`);
  try {
    await steps[name]();
    console.log(`GREEN ${name} ${((Date.now() - start) / 1000).toFixed(1)} s`);
  } catch (error) {
    red = name;
    console.log(`RED ${name} ${((Date.now() - start) / 1000).toFixed(1)} s: ${error.message}`);
  }
  await page?.screenshot({ path: path.join(pictures, `${layout}-${fault}-${part}-${at + 1}-${name}.png`), timeout: 5_000 }).catch(() => undefined);
  if (red !== undefined) {
    const log = path.join(local, "dev.ownmcp.desktop", "logs", "engine.log");
    if (fs.existsSync(log)) console.log(fs.readFileSync(log, "utf8").split("\n").slice(-25).map((line) => `  engine: ${line}`).join("\n"));
    break;
  }
}
for (const child of held) child.kill();
if (["whole", "second", "third", "reinstalled"].includes(part)) for (const name of ["ownmcp-desktop.exe", "ownmcp-stdio.exe", "ownmcp-engine.exe"]) ran("taskkill.exe", ["/F", "/T", "/IM", name]);
const wanted = { none: undefined, settings: "connect" };
const expected = fault in wanted ? wanted[fault] : fault;
console.log(red === expected ? `AS EXPECTED: ${red ?? "every step is green"}` : `NOT AS EXPECTED: red at ${red ?? "no step"}, expected ${expected ?? "no red step"}`);
process.exit(red === expected ? 0 : 1);
