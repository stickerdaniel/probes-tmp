import fs from "node:fs";
import path from "node:path";
import { handleTable, kernel, topWindows } from "./win.ts";
const [label = "", tree = ""] = process.argv.slice(2);
const harness = await import(path.join(tree, "apps/engine/test/harness.ts"));
const { build, buildLaunchers } = await import(path.join(tree, "apps/engine/build.ts"));
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const root = harness.scratch("create");
const bundle = path.join(root, "Own MCP's ünï 名前 folder");
const home = path.join(root, "home of Jörg O'Neill");
for (const directory of [bundle, home]) fs.mkdirSync(directory, { recursive: true });
await harness.buildEngine(root);
fs.copyFileSync(path.join(root, "ownmcp-engine.exe"), path.join(bundle, "ownmcp-engine.exe"));
const [command, stdio] = await buildLaunchers(bundle);
const shell = path.join(bundle, "ownmcp-desktop.exe");
await build(path.join(import.meta.dir, "create-shell.ts"), path.join(root, "shell.exe"));
fs.copyFileSync(path.join(root, "shell.exe"), shell);
const env: Record<string, string> = { ...(process.env as Record<string, string>), USERPROFILE: home, PROBE_UMLAUT: "Grüße, 名前 🙂", PROBE_ÜNÏ: "name with an umlaut", PROBE_EMPTY: "", PROBE_EQUALS: "a=b=c", PROBE_QUOTE: `say "hi" it's`, PROBE_LONG: "ü".repeat(12_000) };
const say = (name: string, value: unknown) => console.log(`CREATE ${label} | ${name} | ${typeof value === "string" ? value : JSON.stringify(value)}`);
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
for (const [program, words] of [["ownmcp", [command, "status", "show"]], ["ownmcp-stdio", [stdio, ...stdioIn(env).slice(1)]]] as const) {
  const record = path.join(bundle, "created.json");
  fs.rmSync(record, { force: true });
  const child = Bun.spawn([...words], { env, cwd: import.meta.dir, stdin: "pipe", stdout: "ignore", stderr: "ignore" });
  await harness.until(async () => fs.existsSync(record), 20_000, "The record of the stand-in app");
  const seen = JSON.parse(fs.readFileSync(record, "utf8"));
  say(`${program}: executable, args, folder`, { right: seen.executable === shell && JSON.stringify(seen.args) === '["--background"]' && seen.cwd === home, executable: path.basename(path.dirname(seen.executable)), args: seen.args, cwd: path.basename(seen.cwd) });
  const upper = (all: Record<string, string>) => new Map(Object.entries(all).map(([name, value]) => [name.toUpperCase(), value]));
  const [given, got] = [upper(env), upper(seen.env)];
  say(`${program}: environment`, { given: given.size, got: got.size, missing: [...given.keys()].filter((name) => !got.has(name) && !/^(GITHUB|RUNNER|ACTIONS|IMAGE)/u.test(name)), changed: [...given].filter(([name, value]) => got.has(name) && got.get(name) !== value).map(([name]) => name), read: Object.fromEntries(["USERPROFILE", "LOCALAPPDATA", "APPDATA", "PROGRAMFILES", "PROGRAMFILES(X86)", "COMPUTERNAME", "PATH", "TEMP", "SYSTEMROOT"].map((name) => [name, got.get(name) === given.get(name) ? "same" : got.has(name) ? `other, ${got.get(name)?.length} characters` : "missing"])), added: [...got.keys()].filter((name) => !given.has(name)), umlaut: got.get("PROBE_UMLAUT"), quote: got.get("PROBE_QUOTE"), long: got.get("PROBE_LONG")?.length });
  await Bun.sleep(500);
  const own = [kernel.OpenProcess(0x1000, 0, seen.pid), kernel.OpenThread(0x0800, 0, seen.thread)].map(BigInt);
  const table = handleTable();
  const objects = own.map((handle) => table.find((row) => row.pid === process.pid && row.handle === handle)?.object);
  const engines = Bun.spawnSync(["tasklist", "/FO", "CSV", "/NH"]).stdout.toString().split("\n").flatMap((line) => { const [image, pid] = line.replaceAll('"', "").split(","); return /^ownmcp(-engine|-stdio)?\.exe$/u.test(image ?? "") ? [{ image, pid: Number(pid) }] : []; });
  say(`${program}: handles to the app held by the caller`, engines.map(({ image, pid }) => ({ image, process: table.filter((row) => row.pid === pid && row.object === objects[0]).length, thread: table.filter((row) => row.pid === pid && row.object === objects[1]).length })));
  say(`${program}: objects of the check are readable`, objects.map((object) => object !== undefined && object !== 0n));
  for (const { image, pid } of engines) say(`${program}: ended alone`, { image, pid, killed: Bun.spawnSync(["taskkill", "/F", "/PID", String(pid)]).exitCode === 0 });
  await child.exited;
  await Bun.sleep(1_500);
  say(`${program}: app runs after its caller was ended`, alive(seen.pid));
  if (alive(seen.pid)) process.kill(seen.pid);
  await Bun.sleep(1_000);
}
const failures: Record<string, () => void> = { "no app": () => {}, "app is no program": () => fs.writeFileSync(shell, "this is no program"), "app is empty": () => fs.writeFileSync(shell, "") };
for (const [name, prepare] of Object.entries(failures)) {
  fs.rmSync(shell, { force: true });
  prepare();
  for (const [program, words] of [["ownmcp", [command, "status", "show"]], ["ownmcp --json", [command, "status", "show", "--json"]], ["ownmcp-stdio", [stdio, ...stdioIn(env).slice(1)]]] as const) {
    const known = new Set(topWindows().map(({ window }) => window));
    const ran = await harness.run(words, { env, stdin: "", timeoutMs: 45_000 });
    const shown = topWindows().filter(({ window }) => !known.has(window));
    if (shown.length > 0) say(`failed start, ${name}, ${program}: windows`, shown);
    say(`failed start, ${name}, ${program}`, { exit: ran.exitCode, fast: ran.ms < 5_000, ms: ran.ms, stdout: ran.stdout.slice(0, 300), stderr: ran.stderr.slice(0, 300) });
  }
}
process.exit(0);
