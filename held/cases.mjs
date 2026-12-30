import { spawn, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, renameSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
if (process.env.GITHUB_ACTIONS !== "true") throw new Error("hosted runner alone");
const [setups, temp] = process.argv.slice(2);
const root = join(process.env.LOCALAPPDATA, "OwnMCP");
const log = join(temp, "held.log");
process.env.HELD_LOG = log;
const programs = ["ownmcp-desktop.exe", "ownmcp-engine.exe", "ownmcp.exe", "ownmcp-stdio.exe", "ownmcp-sqlcipher.node", "ownmcp-icu.dll", "icudt79l.dat"];
const told = [];
const say = (...parts) => { const line = parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" "); told.push(line); console.log(line); };
const ps = (script) => { try { return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); } catch (e) { return `FAILS ${String(e.stderr).trim().slice(0, 300)}`; } };
const setup = async (name, ...flags) => {
  const began = Date.now();
  const child = spawn(join(setups, `${name}.exe`), flags, { stdio: "ignore" });
  const code = await Promise.race([new Promise((ok) => child.once("exit", ok)), delay(90000).then(() => "NO END")]);
  return { code, ms: Date.now() - began };
};
const marker = (file) => { try { return /HELDVERSION-(\d)/.exec(readFileSync(join(root, file), "latin1"))?.[1] ?? "?"; } catch (e) { return e.code; } };
const files = () => programs.map(marker).join("");
const olds = (at = root) => readdirSync(at).filter((f) => f.endsWith(".old"));
const answer = (port = 47321) => new Promise((ok) => { const s = connect(port, "127.0.0.1"); s.setEncoding("utf8").once("data", (d) => { ok(d.trim()); s.destroy(); }).once("error", () => ok("nobody")); s.setTimeout(3000, () => { ok("silent"); s.destroy(); }); });
const answers = async (wanted) => { let got; for (let i = 0; i < 60; i++) { got = await answer(); if (got === wanted) return got; await delay(100); } return got; };
const start = (file, args = [], env = {}) => spawn(file, args, { stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, ...env } });
const killAll = () => { ps("Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force"); };
const runOnce = () => ps("$k = Get-Item HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce -ErrorAction SilentlyContinue; if ($k) { $k.GetValueNames() | Where-Object { $_ -like 'OwnMCP*' } | ForEach-Object { $_ + ' = ' + $k.GetValue($_) } }").split(/\r?\n/).filter(Boolean);
const paths = () => ps("Get-CimInstance Win32_Process -Filter \"Name LIKE 'ownmcp%'\" | ForEach-Object { \"$($_.Name) | $($_.ExecutablePath) | $((Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).Path)\" }").split(/\r?\n/).filter(Boolean);
const reset = async (kind) => {
  killAll();
  await delay(500);
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  for (const v of runOnce()) ps(`Remove-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce -Name '${v.split(" = ")[0]}'`);
  rmSync(log, { force: true });
  const done = await setup(`${kind}-1`, "/S");
  if (done.code !== 0 || files() !== "1111111") throw new Error(`install: ${JSON.stringify([done, files()])}`);
};
const app = async () => { start(join(root, "ownmcp-desktop.exe")).unref(); const got = await answers("v1"); if (got !== "v1") throw new Error(`the first app answers ${got}`); };
const lines = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split(/\r?\n/).map((l) => l.split(" ").slice(1).join(" ")) : []);
const update = ["/S", "/UPDATE", "/R", "/ARGS", "--background"];
const report = async (kind, name, done, wanted, more = {}) => say(kind, "|", name, "|", { ...done, files: files(), answers: await answers(wanted), olds: olds(), runOnce: runOnce().length, ...more });
const cases = {
  "nothing runs": async (kind, name) => report(kind, name, await setup(`${kind}-2`, ...update), "v2"),
  "a click with a connected assistant": async (kind, name) => {
    await app();
    const stdio = start(join(root, "ownmcp-stdio.exe"));
    let first = ""; stdio.stdout.on("data", (d) => (first += d));
    let ended; stdio.once("exit", (c) => (ended = c));
    await delay(1500);
    const done = await setup(`${kind}-2`, ...update);
    await report(kind, name, done, "v2", { assistantHeard: first.trim(), assistantEnded: ended ?? "still runs", log: lines().slice(-6) });
  },
  "an assistant that starts again every 100 ms": async (kind, name) => {
    await app();
    let isOver = false; let starts = 0; let failed = 0; const heard = [];
    const loop = (async () => { while (!isOver) { starts++; await new Promise((ok) => { let c; try { c = start(join(root, "ownmcp-stdio.exe")); } catch { failed++; return ok(); } c.once("error", () => { failed++; ok(); }); c.stdout.on("data", (d) => heard.push(String(d).trim())); c.once("exit", ok); }); await delay(100); } })();
    await delay(1500);
    const done = await setup(`${kind}-2`, ...update);
    const result = { answers: await answers("v2") };
    await delay(1500);
    isOver = true;
    await report(kind, name, done, "v2", { starts, failed, heard: heard.slice(-5), paths: paths(), result });
    killAll(); await loop;
  },
  "a script that holds ownmcp.exe": async (kind, name) => {
    const held = start(join(root, "ownmcp.exe"), ["hold"]);
    await delay(500);
    const done = await setup(`${kind}-2`, ...update);
    await report(kind, name, done, "v2", { scriptAlive: held.exitCode === null, runOnceIs: runOnce(), paths: paths() });
    held.kill();
    await delay(500);
    const commands = runOnce().map((v) => v.split(" = ").slice(1).join(" = "));
    for (const command of commands) ps(`cmd /c '${command.replaceAll("'", "''")}'`);
    await delay(3000);
    say(kind, "|", `${name}, then the command of RunOnce`, "|", { olds: olds(), files: files() });
  },
  "a file that nobody may rename": async (kind, name) => {
    await app();
    const target = join(root, "ownmcp-stdio.exe");
    const lock = spawn("powershell.exe", ["-NoProfile", "-Command", `$f = [IO.File]::Open('${target}', 'Open', 'Read', 'Read'); 'locked'; Start-Sleep 60`], { stdio: ["ignore", "pipe", "ignore"] });
    await new Promise((ok) => lock.stdout.once("data", ok));
    const done = await setup(`${kind}-2`, ...update);
    await report(kind, name, done, "v1", { lockAlive: lock.exitCode === null, log: lines().slice(-4) });
    lock.kill();
  },
  "the same names in another folder": async (kind, name) => {
    const other = join(temp, "other");
    mkdirSync(other, { recursive: true });
    for (const f of programs.slice(0, 4)) copyFileSync(join(root, f), join(other, f));
    const away = start(join(other, "ownmcp-desktop.exe"), [], { HELD_PORT: "47399" });
    await app();
    const done = await setup(`${kind}-2`, ...update);
    await report(kind, name, done, "v2", { otherAnswers: await answer(47399), otherApp: away.exitCode === null });
  },
  "a full disk": async (kind, name) => {
    const vhd = join(temp, `${kind}.vhdx`);
    writeFileSync(join(temp, "disk.txt"), `create vdisk file="${vhd}" maximum=64 type=expandable\r\nselect vdisk file="${vhd}"\r\nattach vdisk\r\ncreate partition primary\r\nformat fs=ntfs quick\r\nassign letter=Q\r\n`);
    execFileSync("diskpart.exe", ["/s", join(temp, "disk.txt")], { stdio: "ignore" });
    try {
      const at = "Q:\\OwnMCP";
      const first = await setup(`${kind}-1`, "/S", `/D=${at}`);
      const own = (f) => { try { return /HELDVERSION-(\d)/.exec(readFileSync(join(at, f), "latin1"))?.[1] ?? "?"; } catch (e) { return e.code; } };
      const before = programs.map(own).join("");
      start(join(at, "ownmcp-desktop.exe")).unref();
      const running = await answers("v1");
      const free = Number(ps("(Get-PSDrive Q).Free"));
      try { execFileSync("fsutil", ["file", "createnew", "Q:\\filler", String(free - 200 * 1024)], { stdio: "ignore" }); } catch (e) { say("filler", String(e)); }
      const done = await setup(`${kind}-2`, ...update.slice(0, 4), "--background", `/D=${at}`);
      say(kind, "|", name, "|", { first, before, running, left: Number(ps("(Get-PSDrive Q).Free")), ...done, files: programs.map(own).join(""), answers: await answers("v1"), olds: olds(at), log: lines().slice(-4) });
    } finally {
      killAll(); await delay(500);
      writeFileSync(join(temp, "disk2.txt"), `select vdisk file="${vhd}"\r\ndetach vdisk\r\n`);
      try { execFileSync("diskpart.exe", ["/s", join(temp, "disk2.txt")], { stdio: "ignore" }); } catch {}
      ps("Remove-Item HKCU:\\Software\\Example -Recurse -ErrorAction SilentlyContinue");
    }
  },
};
const facts = async () => {
  await reset("today");
  await app();
  const engine = join(root, "ownmcp-engine.exe");
  renameSync(engine, `${engine}.1.old`);
  say("FACT paths of processes after a rename", paths());
  say("FACT the renamed program still answers", await answer());
  say("FACT delete of the running renamed file", ps(`Remove-Item '${engine}.1.old' -ErrorAction Stop; 'deleted'`));
  killAll(); await delay(500);
};
try { await facts(); } catch (e) { say("STOPPED facts", String(e)); process.exitCode = 1; }
for (const kind of ["today", "draft"])
  for (const [name, act] of Object.entries(cases)) {
    try { await reset(kind); await act(kind, name); } catch (e) { say("STOPPED", kind, name, String(e)); process.exitCode = 1; }
  }
killAll();
for (let i = 0; i < told.length; i += 5) console.log(`::notice title=held ${i / 5}::${told.slice(i, i + 5).join("\n").replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
process.exit(process.exitCode ?? 0);
