import fs from "node:fs";
import path from "node:path";
import { onFinish, run, script, until } from "./harness.ts";
import { endAll, launch, shown, type Target, targets } from "./installed-targets.ts";

const [bundle = "", here = "", out = "", site = "", standIn = ""] = process.argv.slice(2);
const told: string[] = [];
const say = (line: string) => {
  told.push(line);
  console.log(line);
};

const readers: Partial<Record<NodeJS.Platform, readonly string[]>> = {
  linux: ["/usr/bin/python3", path.join(here, "reader.py")],
  win32: ["pwsh", "-NoProfile", "-NonInteractive", "-File", path.join(here, "reader.ps1")],
  darwin: [path.join(here, "reader")],
};
const reader = async (...words: ReadonlyArray<string>) => run([...(readers[process.platform] ?? []), ...words], { timeoutMs: 90_000 });

type Row = { readonly role: string; readonly text: string };
const rows = async (): Promise<readonly Row[]> => {
  const ran = await reader("read");
  if (ran.exitCode !== 0) throw new Error(`the reader: ${shown(ran)} ${ran.stdout.slice(-300)}`);
  return ran.stdout.split("\n").flatMap((line) => (line.startsWith("{") ? [JSON.parse(line) as Row] : []));
};
let pictures = 0;
const page = async (name: string) => {
  pictures += 1;
  const file = path.join(out, `${process.platform}-${String(pictures).padStart(2, "0")}-${name}.png`);
  const taken = await reader("picture", file);
  if (taken.exitCode !== 0) say(`no picture ${name}: ${shown(taken)}`);
  const seen = await rows();
  const lines = seen.map(({ role, text }) => `${role}: ${text.replaceAll("\n", " / ")}`).filter((line, at, all) => line !== all[at - 1]);
  say(`## window, ${name}\n${lines.join("\n")}`);
  return seen;
};
const press = async (...names: readonly string[]) => {
  for (const name of names) {
    const ran = await reader("press", name);
    if (ran.exitCode === 0) return say(`-> ${ran.stdout.trim()}`);
  }
  say(`-> none of the buttons ${names.join(", ")} is there`);
};

const pressed = (...names: readonly string[]) =>
  until(async () => {
    for (const name of names) {
      const ran = await reader("press", name);
      if (ran.exitCode !== 0) continue;
      say(`-> ${ran.stdout.trim()}`);
      return true;
    }
    return false;
  }, 60_000, `The press on ${names.join(" or ")}`);
const shows = async (what: RegExp, ms = 60_000) => {
  let last: readonly string[] = [];
  await until(async () => {
    last = (await rows().catch(() => [])).map(({ text }) => text.replaceAll("\n", " "));
    return last.some((text) => what.test(text));
  }, ms, `The text ${what} in the window`).catch((error: unknown) => {
    throw new Error(`${error} It shows: ${JSON.stringify(last)}`);
  });
  say(`the window shows: ${last.find((text) => what.test(text))}`);
};
const titles = async () => {
  const command = {
    linux: ["bash", "-c", "for w in $(xdotool search --onlyvisible --name . 2> /dev/null); do xdotool getwindowname $w; done | sort -u"],
    win32: ["pwsh", "-NoProfile", "-Command", "Get-Process | Where-Object MainWindowTitle | ForEach-Object { $_.ProcessName + ': ' + $_.MainWindowTitle }"],
    darwin: ["osascript", "-e", 'tell application "System Events" to get name of every window of (every process whose background only is false)'],
  }[process.platform as "linux"];
  return (await run(command, { timeoutMs: 60_000 })).stdout.replaceAll("\r", "").trim();
};
const screen = async (name: string) => {
  pictures += 1;
  const file = path.join(out, `${process.platform}-${String(pictures).padStart(2, "0")}-screen-${name}.png`);
  const command = {
    linux: ["import", "-window", "root", file],
    win32: ["pwsh", "-NoProfile", "-Command", `Add-Type -AssemblyName System.Drawing, System.Windows.Forms; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $p = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($p).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $p.Save('${file}')`],
    darwin: ["screencapture", "-x", file],
  }[process.platform as "linux"];
  const taken = await run(command, { timeoutMs: 60_000 });
  if (taken.exitCode !== 0) say(`no picture of the screen: ${shown(taken)}`);
};

await script(async () => {
  if (process.env.CI !== "true") throw new Error("only on a disposable runner");
  if (site === "") throw new Error("usage: bun release-day.ts <bundle> <readers> <out> <name of the site> [<stand-in registry>]");
  const target: Target = (await targets[process.platform]?.(path.resolve(bundle))) as Target;
  fs.mkdirSync(out, { recursive: true });
  const server = standIn === "" ? undefined : Bun.serve({
    hostname: "127.0.0.1",
    port: 31_812,
    fetch: (request) => {
      const file = path.join(standIn, ...new URL(request.url).pathname.split("/"));
      return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response(null, { status: 404 });
    },
  });
  const signInPage = standIn === "" ? undefined : Bun.serve({ hostname: "127.0.0.1", port: 8787, fetch: () => new Response("<!doctype html><title>Stand-in sign-in</title><h1>Stand-in sign-in</h1><p>Nobody signs in here.</p>", { headers: { "content-type": "text/html" } }) });
  const killed = async () => {
    await endAll(target.shell);
    await endAll(target.engine);
  };
  onFinish(async () => {
    fs.writeFileSync(path.join(out, `${process.platform}.txt`), `${told.join("\n")}\n`);
    await server?.stop(true);
    await signInPage?.stop(true);
    await killed();
  });
  const installed = await target.install();
  if (installed.exitCode !== 0) throw new Error(`The install failed: ${shown(installed)}`);
  await killed();
  await until(async () => {
    try {
      for (const root of target.dataRoots) fs.rmSync(root, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }, 30_000, "The removal of the profile");
  const asked = async (...command: readonly string[]) => {
    const ran = await run([target.command, ...command, "--json"], { timeoutMs: 120_000 });
    say(`$ ownmcp ${command.join(" ")} --json -> ${ran.exitCode} ${ran.stdout.trim().slice(0, 1500)} ${ran.stderr.trim().slice(0, 400)}`);
  };
  const exact = site.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");

  say(`\n# 1 the app starts from an empty profile, ${new Date().toISOString()}`);
  await launch(target);
  await pressed("Settings");
  await shows(/^Checked /u);
  await shows(/^OwnMCP \d+\.\d+\.\d+$/u);
  await page("settings");
  await asked("integration", "list");

  say("\n# 2 the site comes from the registry");
  await pressed("Accounts");
  await shows(new RegExp(`Sign in to ${exact} once to connect your account`, "u"));
  await page("accounts");

  say("\n# 3 up to the sign-in page");
  await pressed("Add account");
  await shows(new RegExp(`^Connect ${exact}$`, "u"));
  await page("connect");
  say(`windows before: ${await titles()}`);
  await pressed("Connect");
  await shows(new RegExp(`^Finish signing in to ${exact}$`, "u"), 120_000);
  await Bun.sleep(10_000);
  say(`windows with the sign-in open: ${await titles()}`);
  await screen("sign-in");
  await page("waiting");

  say("\n# 4 nobody signs in, the sign-in ends");
  const open = (await titles()).split("\n");
  await pressed("Cancel");
  await until(async () => {
    const ran = await run([target.command, "account", "list", "--json"], { timeoutMs: 60_000 });
    return ran.exitCode === 0 && !/"state":"(?:opening|waiting|checking)"/u.test(ran.stdout);
  }, 60_000, "The end of the sign-in after Cancel");
  await Bun.sleep(3000);
  const left = (await titles()).split("\n");
  say(`windows gone after Cancel: ${JSON.stringify(open.filter((title) => !left.includes(title)))}`);
  await screen("cancelled");
  await page("cancelled");
  await asked("account", "list");
});
