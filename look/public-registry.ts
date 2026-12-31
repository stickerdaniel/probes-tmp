import fs from "node:fs";
import path from "node:path";
import { onFinish, run, script, until } from "./harness.ts";
import { endAll, launch, shown, type Target, targets } from "./installed-targets.ts";

const host = "registry.ownmcp.dev";
const [bundle = "", here = "", out = ""] = process.argv.slice(2);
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

const shell = async (command: string) => {
  const ran = await run(process.platform === "win32" ? ["pwsh", "-NoProfile", "-Command", command] : ["bash", "-c", command], { timeoutMs: 60_000 });
  if (ran.exitCode !== 0) throw new Error(`${command}: ${shown(ran)}`);
  return ran.stdout.trim();
};
const files = process.platform === "win32" ? "C:\\Windows\\System32\\drivers\\etc\\hosts" : "/etc/hosts";
const forget = { linux: "true", darwin: "sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder; sleep 2", win32: "ipconfig /flushdns | Out-Null" }[process.platform as "linux"];
const reach = async () => (await run(["curl", "-sS", "-o", process.platform === "win32" ? "NUL" : "/dev/null", "-w", "%{http_code} %{remote_ip}", "--max-time", "20", `https://${host}/1/metadata/timestamp.json`], { timeoutMs: 30_000 })).stdout;
const blocked = async (on: boolean) => {
  if (process.platform === "win32") {
    const before = fs.readFileSync(files, "utf8").replaceAll(/^.*registry\.ownmcp\.dev.*\r?\n/gmu, "");
    fs.writeFileSync(files, on ? `${before.trimEnd()}\r\n127.0.0.1 ${host}\r\n` : before);
    await shell(forget);
  } else await shell(on ? `echo '127.0.0.1 ${host}' | sudo tee -a /etc/hosts > /dev/null; ${forget}` : `sudo sed ${process.platform === "darwin" ? "-i ''" : "-i"} '/registry.ownmcp.dev/d' /etc/hosts; ${forget}`);
  say(`address blocked: ${on}, curl gets: ${await reach()}`);
};

type Shown = { readonly failure?: string; readonly checkedAt?: string; readonly integrations?: readonly unknown[] };

await script(async () => {
  if (process.env.CI !== "true") throw new Error("only on a disposable runner");
  const target: Target = (await targets[process.platform]?.(path.resolve(bundle))) as Target;
  fs.mkdirSync(out, { recursive: true });
  const killed = async () => {
    await endAll(target.shell);
    await endAll(target.engine);
  };
  onFinish(async () => {
    fs.writeFileSync(path.join(out, `${process.platform}.txt`), `${told.join("\n")}\n`);
    await killed();
  });
  const installed = await target.install();
  if (installed.exitCode !== 0) throw new Error(`The install failed: ${shown(installed)}`);
  await killed();
  const asked = async (...command: readonly string[]) => {
    const ran = await run([target.command, ...command, "--json"], { timeoutMs: 120_000 });
    say(`$ ownmcp ${command.join(" ")} --json -> ${ran.exitCode} ${ran.stdout.trim().slice(0, 1500)} ${ran.stderr.trim().slice(0, 400)}`);
    return ran.stdout;
  };
  const status = async () => {
    const ran = await run([target.command, "status", "show", "--json"], { timeoutMs: 60_000 });
    return ran.exitCode === 0 ? (JSON.parse(ran.stdout) as { registry: Shown }).registry : {};
  };
  const empty = () => until(async () => {
    try {
      for (const root of target.dataRoots) fs.rmSync(root, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }, 30_000, "The removal of the profile");
  const signed = async () => {
    const held = target.dataRoots.map((root) => path.join(root, "registry", "scratch", "timestamp.json")).filter((file) => fs.existsSync(file));
    for (const file of held) {
      const { version, expires } = JSON.parse(fs.readFileSync(file, "utf8")).signed;
      say(`timestamp.json in the app: version ${version}, ends ${expires}`);
    }
    const answer = await fetch(`https://${host}/1/metadata/timestamp.json`).then((response) => response.json(), (error: unknown) => ({ signed: { version: `none, ${error}` } }));
    say(`timestamp.json at the address: version ${answer.signed.version}, ends ${answer.signed.expires}`);
  };
  const stored = () => {
    const found = target.dataRoots.flatMap((root) => (fs.existsSync(path.join(root, "registry")) ? fs.readdirSync(path.join(root, "registry"), { recursive: true, withFileTypes: true }).filter((file) => file.isFile()).map((file) => path.join(file.parentPath, file.name)) : []));
    for (const file of found) say(`stored ${path.basename(path.dirname(file))}/${path.basename(file)} ${new Bun.CryptoHasher("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12)} ${fs.statSync(file).size}`);
  };

  const phase = async (name: string) => {
    say(`\n# ${name}, ${new Date().toISOString()}`);
    say(`profile before the start: ${JSON.stringify(target.dataRoots.map((root) => [root, fs.existsSync(root)]))}`);
    const app = await launch(target);
    say(`the app started: ${JSON.stringify(app.lines)}`);
    await until(async () => {
      const { failure, checkedAt } = await status();
      return failure !== undefined || checkedAt !== undefined;
    }, 120_000, "The first check").catch((error: unknown) => say(`NO FIRST CHECK: ${error}`));
    say(`registry: ${JSON.stringify(await status())}`);
    await asked("integration", "list");
    await Bun.sleep(3000);
    await page(`${name}-start`);
    await press("Add account");
    await Bun.sleep(1500);
    await page(`${name}-add`);
    const before = await status();
    await Bun.sleep(61_000 - (Date.now() % 60_000));
    await press("Check now", "Try again");
    await Bun.sleep(12_000);
    await page(`${name}-add-checked`);
    say(`by hand in the window: ${JSON.stringify(before)} -> ${JSON.stringify(await status())}`);
    await asked("integration", "refresh");
    await press("Close");
    await press("Settings");
    await Bun.sleep(3000);
    await page(`${name}-settings`);
    stored();
    await signed();
    if (name === "public-again") {
      await press("Accounts");
      const opened = await run(target.opener("ownmcp://settings"), { timeoutMs: 30_000 });
      say(`the link to Settings: ${shown(opened)}`);
      await Bun.sleep(4000);
      await page(`${name}-link`);
    }
    say(`the engine answers: ${(await run([target.engine, "doctor"], { timeoutMs: 20_000 })).exitCode === 0}`);
    await killed();
  };

  say(`curl gets: ${await reach()}`);
  await phase("public");
  await blocked(true);
  await phase("blocked-later");
  await empty();
  await phase("blocked-first-start");
  await blocked(false);
  await phase("public-again");
});
