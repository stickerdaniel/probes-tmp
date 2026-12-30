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
  const child = spawn(join(setups, `${name}.exe`), flags, { stdio: "ignore", windowsVerbatimArguments: true });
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
const at = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const runOnce = () => ps(`foreach ($k in Get-Item '${at}', '${at}Once' -ErrorAction SilentlyContinue) { $k.GetValueNames() | Where-Object { $_ -like 'OwnMCP *' } | ForEach-Object { $_ + ' = ' + $k.GetValue($_) } }`).split(/\r?\n/).filter(Boolean);
const clear = () => ps(`Remove-ItemProperty '${at}', '${at}Once' -Name 'OwnMCP *' -ErrorAction SilentlyContinue`);
const forget = () => ps("Remove-Item 'HKCU:\\Software\\Example', 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OwnMCP' -Recurse -ErrorAction SilentlyContinue");
const paths = () => ps("Get-CimInstance Win32_Process -Filter \"Name LIKE 'ownmcp%'\" | ForEach-Object { \"$($_.Name) | $($_.ExecutablePath) | $((Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).Path)\" }").split(/\r?\n/).filter(Boolean);
const reset = async (kind) => {
  killAll();
  await delay(500);
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  clear();
  forget();
  rmSync(log, { force: true });
  const done = await setup(`${kind}-1`, "/S");
  if (done.code !== 0 || files() !== "1111111") throw new Error(`install: ${JSON.stringify([done, files()])}`);
};
const app = async () => { start(join(root, "ownmcp-desktop.exe")).unref(); const got = await answers("v1"); if (got !== "v1") throw new Error(`the first app answers ${got}`); };
const lines = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split(/\r?\n/).map((l) => l.split(" ").slice(1).join(" ")) : []);
const update = ["/S", "/UPDATE", "/R", "/ARGS", "--background"];
const report = async (kind, name, done, wanted, more = {}) => say(kind, "|", name, "|", { ...done, files: files(), answers: await answers(wanted), olds: olds(), runOnce: runOnce().length, ...more });
const holds = (file, sharing, after = file) => spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `$f = $null; $end = (Get-Date).AddSeconds(90); while ($f -eq $null -and (Get-Date) -lt $end) { if (-not [IO.File]::Exists('${after}')) { continue }; try { $f = [IO.File]::Open('${file}', 'Open', 'Read', '${sharing}') } catch {} }; 'held'; Start-Sleep 90`], { stdio: ["ignore", "pipe", "ignore"] });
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
  "a folder with a space, % and an umlaut, cut off in the middle, then the command of the next logon": async (kind, name) => {
    const at = join(temp, "\u00dc 100% te st", "OwnMCP");
    const first = await setup(`${kind}-1`, "/S", `/D=${at}`);
    const own = (f) => { try { return /HELDVERSION-(\d)/.exec(readFileSync(join(at, f), "latin1"))?.[1] ?? "?"; } catch (e) { return e.code; } };
    const before = programs.map(own).join("");
    const lock = spawn("powershell.exe", ["-NoProfile", "-Command", `$f = [IO.File]::Open('${join(at, "ownmcp-stdio.exe")}', 'Open', 'Read', 'Read'); 'locked'; Start-Sleep 60`], { stdio: ["ignore", "pipe", "ignore"] });
    await new Promise((ok) => lock.stdout.once("data", ok));
    const child = spawn(join(setups, `${kind}-2.exe`), [...update.slice(0, 4), "--background", `/D=${at}`], { stdio: "ignore", windowsVerbatimArguments: true });
    for (let i = 0; i < 400 && olds(at).length < 2; i++) await delay(50);
    child.kill(); lock.kill(); await delay(1000); killAll();
    const between = programs.map(own).join("");
    const commands = runOnce().map((v) => v.split(" = ").slice(1).join(" = "));
    const once = spawn("runonce.exe", ["/AlternateShellStartup"], { stdio: "ignore" });
    await Promise.race([new Promise((ok) => once.once("exit", ok)), delay(10000)]);
    await delay(2000);
    const byWindows = programs.map(own).join("");
    if (byWindows !== before) for (const command of commands) ps(`(New-Object -ComObject WScript.Shell).Run('${command.replaceAll("'", "''")}', 0, $true)`);
    say(kind, "|", name, "|", { first, before, between, commands, lengths: commands.map((c) => c.length), byWindows, after: programs.map(own).join(""), answers: await answers("v1"), left: readdirSync(at) });
    once.kill();
  },
  "cut at each step": async (kind, name) => {
    if (kind === "today") return;
    const inward = ["ownmcp-sqlcipher.node", "ownmcp-icu.dll", "icudt79l.dat", "ownmcp.exe", "ownmcp-stdio.exe", "ownmcp-engine.exe", "ownmcp-desktop.exe"];
    const outward = inward.toReversed();
    const here = (f) => existsSync(join(root, f));
    const steps = [
      ...outward.map((file, k) => ({ at: `aside ${k}`, file: join(root, file), after: k === 0 ? join(root, "ownmcp-new", file) : undefined, reached: () => existsSync(join(root, "ownmcp-put-back-1.cmd")) && olds().length === k && runOnce().length > 0 })),
      ...inward.map((file, k) => ({ at: `in ${k}`, file: join(root, "ownmcp-new", file), reached: () => olds().length === 7 && inward.every((f, i) => here(f) === i < k) })),
      { at: "after the last, then the logon", file: join(root, "ownmcp-put-back-1.cmd"), wanted: "v2", reached: () => olds().length === 7 && inward.every(here) },
      { at: "after the last, then a setup that fails", file: join(root, "ownmcp-put-back-1.cmd"), wanted: "v2", fails: true, reached: () => olds().length === 7 && inward.every(here) },
      ...inward.map((file, k) => ({ at: `back ${k}`, file: join(root, `${file}.1.old`), extra: join(root, "ownmcp-new", "ownmcp-desktop.exe"), back: true, reached: () => olds().length === 7 - k && existsSync(join(root, "ownmcp-new", "ownmcp-engine.exe")) && inward.every((f, i) => here(f) === i < k) })),
    ];
    let armed;
    for (const { at: step, file, after, reached, wanted = "v1", extra, fails, back: isBack } of steps) {
      if (files() !== "1111111") await reset(kind);
      const blockers = [file, extra].filter(Boolean).map((f) => holds(f, "ReadWrite", after));
      if (after === undefined && existsSync(file)) await new Promise((ok) => blockers[0].stdout.once("data", ok));
      else await delay(1500);
      const child = spawn(join(setups, `${kind}-2.exe`), update, { stdio: "ignore" });
      const until = Date.now() + 40000;
      let passed = !isBack;
      while (Date.now() < until && child.exitCode === null && !(passed && reached())) { passed ||= olds().length === 7 && here("ownmcp-engine.exe"); await delay(20); }
      const isReached = passed && reached();
      child.kill(); for (const b of blockers) b.kill(); await delay(300);
      const between = files();
      const safe = marker("ownmcp-desktop.exe") === "ENOENT" || /^(1{7}|2{7})$/.test(between);
      if (wanted === "v2") ps(`Set-ItemProperty '${at}' -Name 'OwnMCP ownmcp-put-back-1.cmd' -Value '${armed.replaceAll("'", "''")}'`);
      const commands = runOnce().map((v) => v.split(" = ").slice(1).join(" = "));
      armed ||= commands[0];
      if (fails) {
        const blocker = holds(join(root, "icudt79l.dat"), "ReadWrite");
        await delay(1500);
        say("CUT", step, "the failing setup", await setup(`${kind}-2`, ...update));
        blocker.kill();
      } else {
        if (existsSync(join(root, "ownmcp-desktop.exe"))) { start(join(root, "ownmcp-desktop.exe")).unref(); await answers(wanted); }
        for (const command of commands) ps(`(New-Object -ComObject WScript.Shell).Run('${command.replaceAll("'", "''")}', 0, $true)`);
      }
      const back = await answers(wanted);
      if (!isReached || !safe || back !== wanted || files() !== wanted[1].repeat(7)) process.exitCode = 1;
      say("CUT", step, isReached ? "" : "NOT REACHED", between.replaceAll("ENOENT", "-"), safe ? "safe" : "MIXED", `commands ${commands.length}`, files(), back === wanted && files() === wanted[1].repeat(7) && runOnce().length === 0 ? "GOOD" : `WRONG ${back}`, readdirSync(root).filter((f) => /old$|cmd$|^ownmcp-new$/.test(f)));
      clear();
      killAll(); await delay(200);
    }
  },
  "an old file held while the setup puts back": async (kind, name) => {
    if (kind === "today") return;
    for (const then of ["the next logon", "a new setup"]) {
      await reset(kind); await app();
      const last = holds(join(root, "ownmcp-new", "ownmcp-desktop.exe"), "ReadWrite");
      const old = holds(join(root, "ownmcp.exe.1.old"), "ReadWrite");
      const done = await setup(`${kind}-2`, ...update);
      const state = { files: files(), olds: olds(), rest: readdirSync(root).filter((f) => /cmd$|^ownmcp-new$/.test(f)), runOnce: runOnce().length };
      const again = await setup(`${kind}-2`, ...update);
      const later = { files: files(), olds: olds() };
      last.kill(); old.kill(); await delay(500);
      if (then === "a new setup") say(kind, "|", name, "|", then, { done, state, again, later, third: await setup(`${kind}-2`, ...update), after: files(), answers: await answers("v2"), left: readdirSync(root) });
      else {
        for (const v of runOnce()) ps(`(New-Object -ComObject WScript.Shell).Run('${v.split(" = ").slice(1).join(" = ").replaceAll("'", "''")}', 0, $true)`);
        say(kind, "|", name, "|", then, { done, state, again, later, after: files(), answers: await answers("v1"), left: readdirSync(root) });
      }
    }
  },
  "a new file that nobody can flush": async (kind, name) => {
    if (kind === "today") return;
    await app();
    const reader = holds(join(root, "ownmcp-new", "ownmcp-icu.dll"), "Read,Delete");
    await report(kind, name, await setup(`${kind}-2`, ...update), "v1");
    reader.kill();
  },
  "a long folder": async (kind, name) => {
    if (kind === "today") return;
    for (const length of [60, 139, 140, 141, 142, 200]) {
      const base = join(temp, "l");
      const at = join(base, "x".repeat(length - base.length - 1));
      const done = await setup(`${kind}-1`, "/S", `/D=${at}`);
      say("LONG", at.length, done, existsSync(at) ? readdirSync(at).length : "no folder");
    }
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
const logonFacts = async () => {
  const once = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce";
  const often = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
  const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce";
  for (const how of ["/Explorer", "/AlternateShellStartup"]) {
    const out = join(temp, `logon${how.slice(1, 4)}`);
    mkdirSync(out, { recursive: true });
    const folder = join(out, "\u00dc 100% te st");
    mkdirSync(folder, { recursive: true });
    ps(`if (-not (Test-Path '${once}')) { $null = New-Item '${once}' -Force }`);
    const put = (at, name, command) => ps(`Set-ItemProperty '${at}' -Name '${name}' -Value '${command.replaceAll("'", "''")}'`);
    put(once, "probeplain", `cmd /d /c reg query ${key} /v probeplain > "${out}\\plain.txt" 2>&1`);
    put(once, "!probekept", `cmd /d /c reg query ${key} /v !probekept > "${out}\\kept.txt" 2>&1`);
    put(once, "probefolder", `cmd /d /c cd /d "${folder}" && (for %f in (1) do echo %f > here.txt)`);
    for (const length of [255, 260, 261, 300, 600]) { const start = `cmd /d /c echo ${length}> "${out}\\${length}.txt" & rem `; put(once, `probe${length}`, start + "x".repeat(length - start.length)); }
    put(often, "probeoften", `cmd /d /c echo often > "${out}\\often.txt"`);
    const child = spawn("runonce.exe", [how], { stdio: "ignore" });
    await Promise.race([new Promise((ok) => child.once("exit", ok)), delay(20000)]);
    await delay(3000);
    const seen = readdirSync(out).map((f) => { try { return `${f}=${readFileSync(join(out, f), "utf8").trim().replace(/\s+/g, " ").slice(-60)}`; } catch { return `${f}/${readdirSync(join(out, f)).join()}`; } });
    const left = ps(`(Get-Item '${once}').GetValueNames() -like '*probe*' -join ','`);
    say("LOGON", how, { seen, left });
    ps(`Remove-ItemProperty '${once}' -Name '*probe*' -ErrorAction SilentlyContinue; Remove-ItemProperty '${often}' -Name probeoften -ErrorAction SilentlyContinue`);
    child.kill();
  }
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
for (const kind of ["draft"])
  for (const [name, act] of Object.entries(cases).filter(([name]) => ["cut at each step", "a long folder"].includes(name))) {
    try { await reset(kind); await act(kind, name); } catch (e) { say("STOPPED", kind, name, String(e)); process.exitCode = 1; }
  }
killAll();
for (let i = 0; i < told.length; i += 5) console.log(`::notice title=held ${i / 5}::${told.slice(i, i + 5).join("\n").replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
process.exit(process.exitCode ?? 0);
