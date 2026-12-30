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
const startChrome = async (before = () => {}, folder) => {
  const profile = join(work, `profile ${++count}`);
  mkdirSync(profile);
  before(profile);
  const child = spawn(chromeFile, [`--user-data-dir=${profile}`, "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync", ...(system === "linux" ? ["--no-sandbox"] : []), ...(system === "darwin" ? ["--use-mock-keychain"] : []), "--window-size=900,600", "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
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
  register(profile, id, folder);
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

try {
  if (part === "events") {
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
