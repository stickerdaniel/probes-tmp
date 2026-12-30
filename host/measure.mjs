import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

if (process.env.GITHUB_ACTIONS !== "true") throw new Error("This runs on a hosted runner alone.");
const [part, app, code] = process.argv.slice(2);
const here = import.meta.dirname;
const system = process.platform;
const windows = system === "win32";
const name = "dev.example.probe";
const work = mkdtempSync(join(realpathSync(tmpdir()), "host-"));
const told = [];
const say = (kind, ...rest) => {
  const line = [kind, ...rest.map((r) => (typeof r === "string" ? r : JSON.stringify(r)))].join(" ");
  told.push(line);
  console.log(line);
};
const tell = () => {
  for (let i = 0; i < told.length; i += 25) console.log(`::notice title=${part} ${system} ${i / 25}::${told.slice(i, i + 25).join("\n").replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
};
const run = (file, args, timeout = 60000) => {
  try {
    return execFileSync(file, args, { encoding: "utf8", timeout, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).trim();
  } catch (e) {
    return `FAILS ${String(e.stderr || e.message).trim().slice(0, 400)}`;
  }
};
const powershell = (script) => run("powershell", ["-NoProfile", "-Command", script]);
const program = join(app, windows ? "probe-host.exe" : "probe-host");
const extension = join(work, "ext");
mkdirSync(extension);
for (const file of ["manifest.json", "worker.js"]) copyFileSync(join(here, "ext", file), join(extension, file));

const list = () => {
  if (!windows)
    return run("ps", ["-A", "-ww", "-o", "pid=,ppid=,args="]).split("\n").flatMap((l) => {
      const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l);
      return m ? [{ pid: Number(m[1]), parent: Number(m[2]), line: m[3] }] : [];
    });
  const text = powershell("Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress");
  return JSON.parse(text).map((p) => ({ pid: p.ProcessId, parent: p.ParentProcessId, line: `${p.Name} | ${p.CommandLine ?? ""}` }));
};
const ours = (all) => all.filter((p) => p.pid !== process.pid && p.line.includes("native-host") || p.line.includes("probe-host"));
const short = (p) => `${p.line.includes("cmd.exe") ? "cmd" : p.line.includes("ownmcp-engine") ? "engine" : p.line.includes("conhost") ? "conhost" : "launcher"} ${p.pid}`;
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

const register = (profile, id, folder = join(profile, "NativeMessagingHosts")) => {
  const manifest = JSON.stringify({ name, description: "Probe", path: program, type: "stdio", allowed_origins: [`chrome-extension://${id}/`] });
  if (windows) {
    const file = join(work, `${name}.json`);
    writeFileSync(file, manifest);
    const done = run("reg", ["add", `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${name}`, "/ve", "/t", "REG_SZ", "/d", file, "/f"]);
    if (done.startsWith("FAILS")) throw new Error(done);
    return;
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.json`), manifest);
};
const policy = (value) => {
  if (!windows) return;
  const key = "HKLM\\SOFTWARE\\Policies\\Google\\Chrome";
  const done = value === "none" ? run("reg", ["delete", key, "/v", "NativeHostsExecutablesLaunchDirectly", "/f"]) : run("reg", ["add", key, "/v", "NativeHostsExecutablesLaunchDirectly", "/t", "REG_DWORD", "/d", value, "/f"]);
  say("POLICY", value, done.slice(0, 120));
};

const chromeFile = { linux: "/opt/google/chrome/chrome", win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" }[system];
let count = 0;
const startChrome = async (before = () => {}, folder, file = chromeFile, registering = register) => {
  const profile = join(work, `profile ${++count}`);
  mkdirSync(profile);
  before(profile);
  const child = spawn(file, [`--user-data-dir=${profile}`, "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync", ...(system === "linux" ? ["--no-sandbox"] : []), ...(system === "darwin" ? ["--use-mock-keychain"] : []), "--window-size=900,600", "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  let errors = "";
  child.stderr.setEncoding("utf8").on("data", (c) => (errors += c));
  let n = 0;
  let rest = "";
  const waiting = new Map();
  child.stdio[3].on("error", () => {});
  child.stdio[4].on("error", () => {});
  child.stdio[4].setEncoding("utf8").on("data", (c) => {
    rest += c;
    for (let i = rest.indexOf("\0"); i >= 0; i = rest.indexOf("\0")) {
      const m = JSON.parse(rest.slice(0, i));
      rest = rest.slice(i + 1);
      waiting.get(m.id)?.(m);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      const id = ++n;
      const t = setTimeout(() => no(new Error(`no answer: ${method}`)), 60000);
      waiting.set(id, (m) => {
        clearTimeout(t);
        waiting.delete(id);
        m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result);
      });
      child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  const { id } = await send("Extensions.loadUnpacked", { path: extension });
  registering(profile, id, folder);
  let worker;
  for (let i = 0; i < 200 && !worker; i++) {
    worker = (await send("Target.getTargets")).targetInfos.find((t) => t.type === "service_worker" && t.url.includes(id));
    if (!worker) await delay(50);
  }
  const { sessionId } = await send("Target.attachToTarget", { targetId: worker.targetId, flatten: true });
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  for (let i = 0; i < 200 && !(await ev("typeof globalThis.shut === 'function'").catch(() => false)); i++) await delay(25);
  return { child, id, send, ev, worker, sessionId, profile, errors: () => errors.split("\n").filter((l) => /native|host/i.test(l)).slice(-5) };
};
const end = async (chrome) => {
  if (chrome.child.exitCode === null && chrome.child.signalCode === null) {
    const gone = new Promise((ok) => chrome.child.once("exit", ok));
    chrome.send("Browser.close").catch(() => {});
    await Promise.race([gone, delay(8000)]);
    chrome.child.kill("SIGKILL");
  }
  await delay(500);
  try {
    rmSync(chrome.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {}
};

const startEngine = async () => {
  const child = spawn("bun", [join(code, "apps", "engine", "probe", "standin.ts")], { cwd: code, stdio: ["pipe", "pipe", "inherit"], shell: false });
  const events = [];
  createInterface({ input: child.stdout }).on("line", (l) => events.push(JSON.parse(l)));
  const until = async (fits, from = 0, limit = 30000) => {
    for (const began = Date.now(); Date.now() - began < limit; await delay(10)) {
      const found = events.slice(from).find(fits);
      if (found) return found;
    }
    return undefined;
  };
  if (!(await until((e) => e.event === "listening"))) throw new Error("The stand-in does not listen.");
  return { events, until, reply: (size) => child.stdin.write(`${size}\n`), stop: async () => { const gone = new Promise((ok) => child.once("exit", ok)); child.stdin.end(); await Promise.race([gone, delay(3000)]); child.kill("SIGKILL"); } };
};
const connected = async (chrome) => {
  await chrome.ev("open()");
  for (let i = 0; i < 100; i++) {
    const found = ours(list());
    if (found.some((p) => p.line.includes("ownmcp-engine"))) return found;
    await delay(100);
  }
  throw new Error(`no host: ${JSON.stringify([await chrome.ev("seen"), chrome.errors()])}`);
};
const chain = (found) => {
  const all = new Map(list().map((p) => [p.pid, p]));
  const names = [];
  for (let p = found.find((q) => q.line.includes("ownmcp-engine")); p && names.length < 5; p = all.get(p.parent)) names.push(windows ? p.line.split(" |")[0] : p.line.split(" ").slice(0, 3).join(" ").slice(-60));
  return names.join(" < ");
};

const bytes = async (way) => {
  const engine = await startEngine();
  const chrome = await startChrome();
  try {
    const found = await connected(chrome);
    say("WAY", way, chain(found));
    if (!(await engine.until((e) => e.event === "linked"))) throw new Error("no link");
    for (const size of [10, 13, 26, 256, 0x0a0d1a, 0x1a0a0d, 0x0d1a00, 67108864]) {
      const from = engine.events.length;
      const began = Date.now();
      await chrome.ev(`sendOf(${size})`);
      const frame = await engine.until((e) => e.event === "frame", from, 60000);
      const expected = createHash("sha256").update(`"${"x".repeat(size - 2)}"`).digest("hex");
      say("UP", way, size, frame ? { header: frame.header, same: frame.sha256 === expected && frame.length === size, ms: frame.at - began } : "NO FRAME", frame ? "" : engine.events.slice(from));
    }
    for (const size of [10, 13, 26, 256, 0x0a0d1a, 0x0d0a1a, 0x0d1a00, 1048576]) {
      const from = await chrome.ev("seen.length");
      const began = Date.now();
      engine.reply(size);
      let got;
      for (let i = 0; i < 1000 && !got; i++) {
        got = (await chrome.ev("seen"))[from];
        if (!got) await delay(10);
      }
      const length = size < 24 ? size - 8 : size - 18;
      say("DOWN", way, size, got ? { same: got.length === length && got.clean === true, gone: got.gone, ms: got.at - began } : "NO MESSAGE");
    }
    engine.reply(1048577);
    await delay(1500);
    say("DOWN", way, 1048577, "one byte more than Chrome takes", (await chrome.ev("seen")).at(-1));
  } catch (e) {
    say("STOPPED", `bytes ${way}`, String(e), chrome.errors());
    process.exitCode = 1;
  } finally {
    await end(chrome);
    await engine.stop();
  }
};

const events = {
  "port closed": (c) => c.ev("shut()"),
  "worker stopped": async (c) => {
    await c.send("Target.closeTarget", { targetId: c.worker.targetId });
    return async () => `worker listed after: ${(await c.send("Target.getTargets")).targetInfos.some((t) => t.type === "service_worker" && t.url.includes(c.id))}`;
  },
  "extension removed": (c) => c.send("Extensions.uninstall", { id: c.id }),
  "quit": (c) => void c.send("Browser.close").catch(() => {}),
  "killed": (c) => void c.child.kill("SIGKILL"),
};
const times = async (way, state, repeat) => {
  for (const [event, act] of Object.entries(events))
    for (let round = 0; round < repeat; round++) {
      const engine = state === "linked" ? await startEngine() : undefined;
      const chrome = await startChrome();
      try {
        const found = await connected(chrome);
        if (engine && !(await engine.until((e) => e.event === "linked"))) throw new Error("no link");
        await delay(500);
        const left = new Map(found.map((p) => [p.pid, short(p)]));
        const from = engine?.events.length ?? 0;
        const gone = {};
        const began = Date.now();
        const after = await act(chrome);
        const acted = Date.now() - began;
        for (; left.size > 0 && Date.now() - began < 20000; await delay(5)) for (const [pid, what] of left) if (!alive(pid)) { gone[what] = Date.now() - began; left.delete(pid); }
        const seen = engine ? (await engine.until((e) => e.event === "ended" || e.event === "broken", from, 1000)) : undefined;
        say("TIME", way, state, event, { gone, last: left.size === 0 ? Math.max(...Object.values(gone)) : "STILL THERE", left: [...left.values()], commandAnswered: acted, engineSaw: seen ? `${seen.event} after ${seen.at - began}` : engine ? "nothing" : undefined }, typeof after === "function" ? await after() : "");
      } catch (e) {
        say("STOPPED", `${way} ${state} ${event}`, String(e), chrome.errors());
        process.exitCode = 1;
      } finally {
        await end(chrome);
        await engine?.stop();
      }
    }
};

const usage = (pid) => {
  if (system === "linux") {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
    const roll = readFileSync(`/proc/${pid}/smaps_rollup`, "utf8");
    const of = (key) => Math.round(Number(new RegExp(`^${key}:\\s+(\\d+)`, "m").exec(roll)[1]) / 1024);
    return { cpuMs: (Number(stat[11]) + Number(stat[12])) * 10, rssMb: of("Rss"), pssMb: of("Pss"), privateMb: of("Private_Dirty") };
  }
  if (system === "darwin") {
    const [rss, time] = run("ps", ["-o", "rss=,time=", "-p", String(pid)]).split(/\s+/);
    const cpuMs = Math.round(time.split(":").reduce((a, b) => a * 60 + Number(b), 0) * 1000);
    const foot = run("footprint", ["-p", String(pid)]);
    return { cpuMs, rssMb: Math.round(Number(rss) / 1024), footprint: /Footprint:\s*([\d.]+ \w+)/.exec(foot)?.[1] ?? foot.slice(0, 120) };
  }
  const [cpu, set, own] = powershell(`$p = Get-Process -Id ${pid}; $p.TotalProcessorTime.TotalMilliseconds; $p.WorkingSet64; $p.PrivateMemorySize64`).split(/\s+/).map(Number);
  return { cpuMs: Math.round(cpu), rssMb: Math.round(set / 1048576), privateMb: Math.round(own / 1048576) };
};
const idle = async (profiles) => {
  const chromes = [];
  try {
    for (let i = 0; i < profiles; i++) {
      chromes.push(await startChrome());
      await connected(chromes.at(-1));
    }
    const found = ours(list());
    await delay(30000);
    const first = new Map(found.map((p) => [p.pid, usage(p.pid)]));
    const began = Date.now();
    for (const p of found) say("IDLE", `${profiles} profiles`, "after 30 s", short(p), first.get(p.pid));
    for (const minute of [5, 10]) {
      await delay(Math.max(0, began + minute * 60000 - Date.now()));
      for (const p of found) {
        const now = usage(p.pid);
        say("IDLE", `${profiles} profiles`, `after ${minute} min`, short(p), now, `cpu since the first look ${now.cpuMs - first.get(p.pid).cpuMs} ms`);
      }
    }
  } catch (e) {
    say("STOPPED", `idle ${profiles}`, String(e));
    process.exitCode = 1;
  } finally {
    for (const chrome of chromes) await end(chrome);
  }
};

const idOf = (text, encoding) => [...createHash("sha256").update(Buffer.from(text, encoding)).digest("hex").slice(0, 32)].map((c) => String.fromCharCode(97 + Number.parseInt(c, 16))).join("");
const look = async (way) => {
  const chrome = await startChrome();
  try {
    say("CHROME", (await chrome.send("Browser.getVersion")).product);
    say("ID", way, { path: extension, given: chrome.id, utf8: idOf(extension, "utf8") === chrome.id, utf16: idOf(extension, "utf16le") === chrome.id });
    const found = await connected(chrome);
    say("WAY", way, chain(found));
    for (const p of found) say("PROCESS", p.line);
  } catch (e) {
    say("STOPPED", `look ${way}`, String(e), chrome.errors());
    process.exitCode = 1;
  } finally {
    await end(chrome);
  }
};
const throughLink = async () => {
  const real = join(homedir(), "Library", "Application Support", "Google", "Chrome", "NativeMessagingHosts");
  const there = existsSync(real);
  mkdirSync(real, { recursive: true });
  const chrome = await startChrome((profile) => symlinkSync(real, join(profile, "NativeMessagingHosts")), real);
  try {
    say("LINK", "the usual folder was there before:", there, "started through the link:", chain(await connected(chrome)));
  } catch (e) {
    say("LINK", "NOT STARTED", String(e), chrome.errors());
  } finally {
    await end(chrome);
    rmSync(join(real, `${name}.json`), { force: true });
  }
};

const failure = async (chrome) => {
  await chrome.ev("open()");
  for (let i = 0; i < 40; i++) {
    const seen = await chrome.ev("seen");
    if (seen.some((e) => e.gone !== undefined)) return { seen: seen.at(-1).gone, processes: ours(list()).length };
    await delay(100);
  }
  return { seen: "connected", processes: ours(list()).length };
};
const attempt = async (what, act, ...how) => {
  let chrome;
  try {
    chrome = await startChrome(...how);
    await act(chrome);
  } catch (e) {
    say("STOPPED", what, String(e), chrome?.errors() ?? "");
    process.exitCode = 1;
  } finally {
    if (chrome) await end(chrome);
  }
};
const removal = async (what, chrome, steps) => {
  await chrome.ev("keep()");
  for (let i = 0; i < 100 && !ours(list()).some((p) => p.line.includes("ownmcp-engine")); i++) await delay(100);
  say("REMOVAL", what, "before", ours(list()).map(short));
  const began = Date.now();
  for (const [name, step] of steps) say("REMOVAL", what, name, String(await step()).slice(0, 200), `${Date.now() - began} ms`);
  for (const second of [1, 5, 30]) {
    await delay(Math.max(0, began + second * 1000 - Date.now()));
    say("REMOVAL", what, `after ${second} s`, ours(list()).map(short), await chrome.ev("({ tries, last: seen.at(-1)?.gone })"));
  }
  await chrome.ev("leave()");
};
const placesOnWindows = async () => {
  const key = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${name}`;
  const small = "C:\\Windows\\SysWOW64\\reg.exe";
  const folder = join(work, "installed folder");
  const beside = join(folder, `${name}.json`);
  const copy = () => {
    mkdirSync(folder, { recursive: true });
    for (const file of ["probe-host.exe", "ownmcp-engine.exe"]) if (!existsSync(join(folder, file))) copyFileSync(join(app, file), join(folder, file));
  };
  const asSetup = (_, id) => {
    copy();
    writeFileSync(beside, JSON.stringify({ name, description: "Probe", path: "probe-host.exe", type: "stdio", allowed_origins: [`chrome-extension://${id}/`] }));
    say("WRITTEN", run(small, ["add", key, "/ve", "/t", "REG_SZ", "/d", beside, "/f"]));
    for (const view of ["64", "32"]) say("VIEW", view, run("reg", ["query", key, "/ve", `/reg:${view}`]).replace(/\s+/g, " "));
  };
  await attempt("the 32-bit value", async (chrome) => {
    say("CHROME", (await chrome.send("Browser.getVersion")).product);
    say("FOUND", "Chrome, written by a 32-bit program, relative path", chain(await connected(chrome)));
  }, undefined, undefined, undefined, asSetup);
  await attempt("Edge", async (edge) => {
    say("CHROME", (await edge.send("Browser.getVersion")).product);
    say("FOUND", "Edge without a key of its own", await failure(edge), chain(ours(list())));
  }, undefined, undefined, "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", asSetup);
  const remove = () => run("reg", ["delete", key, "/f"]);
  const kill = () => powershell(`Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like '*\\installed folder\\*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.Name }`);
  const erase = async () => {
    for (let i = 0; i < 50; i++) {
      try {
        rmSync(folder, { recursive: true });
        return `gone at try ${i + 1}`;
      } catch (e) {
        await delay(100);
      }
    }
    return "HELD";
  };
  for (const [what, steps] of [["value first", [["value", remove], ["end", kill], ["files", erase]]], ["host first", [["end", kill], ["wait", () => delay(3000)], ["value", remove], ["files", erase]]]])
    await attempt(what, (chrome) => removal(what, chrome, steps), undefined, undefined, undefined, asSetup);
  const policies = "HKLM\\SOFTWARE\\Policies\\Google\\Chrome";
  for (const [what, on, off] of [
    ["no user hosts", ["add", policies, "/v", "NativeMessagingUserLevelHosts", "/t", "REG_DWORD", "/d", "0", "/f"], ["delete", policies, "/v", "NativeMessagingUserLevelHosts", "/f"]],
    ["this name is blocked", ["add", `${policies}\\NativeMessagingBlocklist`, "/v", "1", "/t", "REG_SZ", "/d", name, "/f"], ["delete", `${policies}\\NativeMessagingBlocklist`, "/f"]],
  ]) {
    say("POLICY", what, run("reg", on));
    await attempt(what, async (chrome) => say("POLICY", what, await failure(chrome)), undefined, undefined, undefined, asSetup);
    run("reg", off);
  }
  remove();
};
const placesOnLinux = async () => {
  const root = join(work, "package");
  const etc = "/etc/opt/chrome/native-messaging-hosts";
  const pack = (id) => {
    for (const folder of ["DEBIAN", "usr/bin", etc.slice(1)]) mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, "DEBIAN/control"), "Package: probe-host\nVersion: 1\nArchitecture: amd64\nMaintainer: Probe <probe@example.org>\nDescription: Probe\n");
    copyFileSync(join(code, "apps/desktop/src-tauri/linux/postrm"), join(root, "DEBIAN/postrm"));
    for (const file of ["probe-host", "ownmcp-engine"]) copyFileSync(join(app, file), join(root, "usr/bin", file));
    writeFileSync(join(root, etc, `${name}.json`), JSON.stringify({ name, description: "Probe", path: "/usr/bin/probe-host", type: "stdio", allowed_origins: [`chrome-extension://${id}/`] }));
    run("chmod", ["-R", "u=rwX,go=rX", root]);
    run("chmod", ["755", join(root, "DEBIAN/postrm"), join(root, "usr/bin/probe-host"), join(root, "usr/bin/ownmcp-engine")]);
    say("PACKAGE", run("dpkg-deb", ["--root-owner-group", "-b", root, join(work, "probe.deb")]), run("sudo", ["dpkg", "-i", join(work, "probe.deb")]).slice(-100));
  };
  const drop = () => run("sudo", ["dpkg", "-r", "probe-host"]);
  await attempt("the package", async (chrome) => {
    say("CHROME", (await chrome.send("Browser.getVersion")).product);
    say("FOUND", "Chrome with a data folder of its own, file under /etc", chain(await connected(chrome)));
    await chrome.ev("shut()");
    await removal("dpkg -r", chrome, [["dpkg", drop]]);
    say("REMOVAL", "files", existsSync(join(etc, `${name}.json`)), existsSync("/usr/bin/probe-host"), existsSync("/usr/bin/ownmcp-engine"));
  }, undefined, undefined, undefined, (_, id) => pack(id));
  const managed = "/etc/opt/chrome/policies/managed";
  for (const [what, value] of [["no user hosts", { NativeMessagingUserLevelHosts: false }], ["this name is blocked", { NativeMessagingBlocklist: [name] }]]) {
    writeFileSync(join(work, "policy.json"), JSON.stringify(value));
    say("POLICY", what, run("sudo", ["install", "-D", "-m", "644", join(work, "policy.json"), join(managed, "probe.json")]));
    await attempt(what, async (chrome) => say("POLICY", what, "host of the user", await failure(chrome)));
    await attempt(what, async (chrome) => say("POLICY", what, "host of the system", await failure(chrome)), undefined, undefined, undefined, (_, id) => pack(id));
    drop();
  }
  run("sudo", ["rm", join(managed, "probe.json")]);
};
const placesOnMac = async () => {
  const source = join(work, "where.c");
  writeFileSync(source, '#include <mach-o/dyld.h>\n#include <stdio.h>\n#include <stdlib.h>\nint main(void) { char path[4096]; unsigned size = sizeof path; _NSGetExecutablePath(path, &size); FILE *out = fopen("/tmp/probe-where", "w"); fputs(path, out); fclose(out); return 0; }\n');
  const bundle = (parent) => {
    const made = join(parent, "Probe.app");
    const inside = join(made, "Contents", "MacOS");
    mkdirSync(inside, { recursive: true });
    writeFileSync(join(made, "Contents", "Info.plist"), '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>where</string><key>CFBundleIdentifier</key><string>dev.example.probe</string><key>CFBundlePackageType</key><string>APPL</string><key>LSUIElement</key><true/></dict></plist>');
    say("BUILD", run("cc", [source, "-o", join(inside, "where")]));
    for (const file of ["probe-host", "ownmcp-engine"]) copyFileSync(join(app, file), join(inside, file));
    say("SIGN", run("codesign", ["--force", "--deep", "--sign", "-", made]));
    return made;
  };
  const mark = (file) => run("xattr", ["-r", "-w", "com.apple.quarantine", "0081;67000000;Safari;", file]);
  const downloads = join(homedir(), "Downloads");
  const downloaded = bundle(downloads);
  const opened = async (what, file) => {
    rmSync("/tmp/probe-where", { force: true });
    const said = run("open", ["-n", file], 20000);
    for (let i = 0; i < 100 && !existsSync("/tmp/probe-where"); i++) await delay(100);
    say("OPENED", what, existsSync("/tmp/probe-where") ? readFileSync("/tmp/probe-where", "utf8") : "NO START", said);
  };
  await opened("downloads, no mark", downloaded);
  mark(downloaded);
  say("MARK", run("xattr", ["-l", downloaded]), run("spctl", ["--status"]));
  await opened("downloads, quarantine", downloaded);
  const file = join(downloaded, "Contents", "MacOS", "probe-host");
  const at = (path) => (profile, id) => {
    const folder = join(profile, "NativeMessagingHosts");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${name}.json`), JSON.stringify({ name, description: "Probe", path, type: "stdio", allowed_origins: [`chrome-extension://${id}/`] }));
  };
  await attempt("quarantined bundle", async (chrome) => {
    say("CHROME", (await chrome.send("Browser.getVersion")).product);
    const seen = await failure(chrome);
    say("FOUND", "Chrome starts the launcher of a quarantined bundle", seen, ours(list()).map((p) => p.line));
  }, undefined, undefined, undefined, at(file));
  const image = join(work, "probe.dmg");
  const holder = join(work, "image");
  mkdirSync(holder);
  bundle(holder);
  say("IMAGE", run("hdiutil", ["create", "-srcfolder", holder, "-volname", "Probe", "-format", "UDZO", image], 120000).slice(-120));
  mark(image);
  say("IMAGE", run("hdiutil", ["attach", "-nobrowse", image], 60000).slice(-120));
  await opened("disk image with a mark", "/Volumes/Probe/Probe.app");
  say("IMAGE", run("hdiutil", ["detach", "/Volumes/Probe", "-force"]).slice(-120));
  await attempt("trash", async (chrome) => {
    await connected(chrome);
    say("TRASH", "before", ours(list()).map((p) => p.line));
    const trash = join(homedir(), ".Trash", "Probe.app");
    say("TRASH", run("mv", [downloaded, trash]));
    for (const second of [1, 5, 10]) {
      await delay(second === 1 ? 1000 : 4500);
      say("TRASH", `after about ${second} s`, ours(list()).map((p) => p.line));
    }
    say("TRASH", "a new try", await failure(chrome));
    rmSync(trash, { recursive: true, force: true });
  }, undefined, undefined, undefined, at(file));
  const managed = "/Library/Managed Preferences";
  for (const [what, setting, value] of [["no user hosts", "NativeMessagingUserLevelHosts", ["-bool", "false"]], ["this name is blocked", "NativeMessagingBlocklist", ["-array", name]]]) {
    run("sudo", ["mkdir", "-p", managed]);
    say("POLICY", what, run("sudo", ["defaults", "write", `${managed}/com.google.Chrome`, setting, ...value]), run("sudo", ["killall", "cfprefsd"]));
    await delay(2000);
    await attempt(what, async (chrome) => say("POLICY", what, await failure(chrome)));
    run("sudo", ["rm", `${managed}/com.google.Chrome.plist`]);
    run("sudo", ["killall", "cfprefsd"]);
  }
  rmSync(downloaded, { recursive: true, force: true });
};

try {
  if (part === "places") {
    await (windows ? placesOnWindows() : system === "darwin" ? placesOnMac() : placesOnLinux());
  } else if (part === "events") {
    await look("default");
    if (system === "darwin") await throughLink();
    for (const way of windows ? ["1", "0"] : ["only way"]) {
      policy(way);
      await bytes(way);
      for (const state of ["waiting", "linked"]) await times(way, state, windows ? 2 : 3);
    }
    policy("none");
  } else {
    say(run("bun", [join(here, "restart.ts"), join(app, windows ? "ownmcp-engine.exe" : "ownmcp-engine")], 120000));
    for (const profiles of [1, 3]) await idle(profiles);
  }
} finally {
  await delay(3000);
  say("REMAINING", ours(list()).map((p) => p.line));
  if (windows) run("reg", ["delete", `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${name}`, "/f"]);
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch (e) {
    say("LEFT BEHIND", String(e));
  }
}
tell();
process.exit(process.exitCode ?? 0);
