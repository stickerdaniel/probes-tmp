import { CString, dlopen, ptr } from "bun:ffi";
import fs from "node:fs";
import path from "node:path";

const kernel = dlopen("kernel32.dll", {
  CreateToolhelp32Snapshot: { args: ["u32", "u32"], returns: "ptr" },
  Process32FirstW: { args: ["ptr", "ptr"], returns: "i32" },
  Process32NextW: { args: ["ptr", "ptr"], returns: "i32" },
  OpenProcess: { args: ["u32", "i32", "u32"], returns: "ptr" },
  TerminateProcess: { args: ["ptr", "u32"], returns: "i32" },
  CloseHandle: { args: ["ptr"], returns: "i32" },
  CreateJobObjectW: { args: ["ptr", "ptr"], returns: "ptr" },
  SetInformationJobObject: { args: ["ptr", "i32", "ptr", "u32"], returns: "i32" },
  AssignProcessToJobObject: { args: ["ptr", "ptr"], returns: "i32" },
}).symbols;
const user = dlopen("user32.dll", {
  FindWindowW: { args: ["ptr", "ptr"], returns: "ptr" },
  PostMessageW: { args: ["ptr", "u32", "u64", "i64"], returns: "i32" },
}).symbols;
const title = Buffer.from("OwnMCP cannot start\0", "utf16le");
const message = () => user.FindWindowW(null, ptr(title));
const nt = dlopen("ntdll.dll", { NtSuspendProcess: { args: ["ptr"], returns: "i32" }, NtResumeProcess: { args: ["ptr"], returns: "i32" } }).symbols;
void CString;

type Proc = { pid: number; parent: number; name: string };
const processes = (): Proc[] => {
  const snapshot = kernel.CreateToolhelp32Snapshot(2, 0);
  const entry = Buffer.alloc(568);
  entry.writeUInt32LE(568, 0);
  const found: Proc[] = [];
  for (let more = kernel.Process32FirstW(snapshot, ptr(entry)); more !== 0; more = kernel.Process32NextW(snapshot, ptr(entry))) {
    const name = entry.toString("utf16le", 44, 564);
    found.push({ pid: entry.readUInt32LE(8), parent: entry.readUInt32LE(32), name: name.slice(0, name.indexOf("\0")) });
  }
  kernel.CloseHandle(snapshot);
  return found;
};
const withProcess = (pid: number, use: (handle: any) => void) => {
  const handle = kernel.OpenProcess(0x1fffff, 0, pid);
  if (!handle) return false;
  use(handle);
  kernel.CloseHandle(handle);
  return true;
};
const kill = (pid: number) => withProcess(pid, (handle) => kernel.TerminateProcess(handle, 1));
const webviews = () => processes().filter(({ name }) => name === "msedgewebview2.exe");
const browsers = () => {
  const all = webviews();
  return all.filter(({ parent }) => !all.some(({ pid }) => pid === parent));
};
const ours = () => processes().filter(({ name }) => /^(ownmcp.*|msedgewebview2)\.exe$/.test(name));

const local = process.env.LOCALAPPDATA ?? "";
const app = process.env.APP ?? path.join(local, "OwnMCP", "ownmcp-desktop.exe");
const data = path.join(local, "dev.ownmcp.desktop");

const clean = async (fresh: boolean) => {
  for (let i = 0; i < 100 && ours().length > 0; i++) {
    for (const { pid } of ours()) kill(pid);
    await Bun.sleep(50);
  }
  if (fresh)
    for (let i = 0; i < 40; i++)
      try {
        fs.rmSync(data, { recursive: true, force: true });
        break;
      } catch {
        await Bun.sleep(100);
      }
};

const start = (args: string[] = [], env: Record<string, string> = {}) => {
  const at = performance.now();
  const child = Bun.spawn([app, ...args], { stdin: "ignore", stdout: "ignore", stderr: "pipe", env: { ...process.env, ...env } });
  const lines: string[] = [];
  void (async () => {
    let rest = "";
    for await (const chunk of child.stderr.pipeThrough(new TextDecoderStream())) {
      const parts = (rest + chunk).split(/\r?\n/);
      rest = parts.pop() ?? "";
      lines.push(...parts.map((line) => `${Math.round(performance.now() - at)}: ${line}`));
    }
  })();
  const started = () => lines.find((line) => line.endsWith(": started"));
  const wait = async (ms: number) => {
    for (const end = performance.now() + ms; performance.now() < end && started() === undefined && child.exitCode === null; ) await Bun.sleep(20);
    return started() !== undefined;
  };
  return { child, lines, wait };
};

const powershell = (command: string) => Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command]).stdout.toString();
let dumps = 0;
const describe = (pid: number, stacks: boolean) => {
  console.log(powershell(`Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(ownmcp.*|msedgewebview2|WerFault|dwwin)\\.exe$' } | ForEach-Object { "$($_.ProcessId) <- $($_.ParentProcessId) $($_.CreationDate.ToString('HH:mm:ss.fff')) $($_.CommandLine)".Substring(0, [Math]::Min(420, "$($_.ProcessId) <- $($_.ParentProcessId) $($_.CreationDate.ToString('HH:mm:ss.fff')) $($_.CommandLine)".Length)) }; Get-Process ownmcp-desktop | ForEach-Object { "title '$($_.MainWindowTitle)' responding $($_.Responding)" }`));
  const cdb = "C:\\Program Files (x86)\\Windows Kits\\10\\Debuggers\\x64\\cdb.exe";
  if (stacks && dumps++ < 4 && fs.existsSync(cdb)) {
    const out = Bun.spawnSync([cdb, "-pv", "-p", String(pid), "-c", "~*kc 24; q"], { env: { ...process.env, _NT_SYMBOL_PATH: "" }, timeout: 60_000 }).stdout.toString();
    console.log(out.slice(out.indexOf("  0  Id:") - 10).slice(0, 7000));
  }
  const root = path.join(data, "EBWebView");
  console.log("folder", fs.existsSync(root) ? fs.readdirSync(root).join(" ") : "missing");
};

const mode = process.argv[2];
const minutes = Number(process.argv[3]);
const patience = Number(process.argv[4] ?? 12_000);
const end = Date.now() + minutes * 60_000;

if (mode === "sweep") {
  let n = 0;
  let hangs = 0;
  const times: number[] = [];
  while (Date.now() < end && hangs < 5) {
    const delay = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1200, 1400, 1700, 2000, 2500, 3000][n % 16] ?? 0;
    const fresh = Math.floor(n / 16) % 2 === 0;
    n++;
    await clean(fresh);
    const first = start();
    await Bun.sleep(delay);
    const left = webviews().length;
    kill(first.child.pid);
    await first.child.exited;
    const second = start();
    const at = Date.now();
    const ok = await second.wait(patience);
    if (ok) times.push(Date.now() - at);
    const state = ok ? "ok" : second.child.exitCode === null ? "HANG" : `exit ${second.child.exitCode}`;
    if (!ok || n <= 32) console.log(`#${n} delay ${delay} fresh ${fresh} webviews at the kill ${left} first ${JSON.stringify(first.lines)} second ${state} ${JSON.stringify(second.lines)}`);
    if (!ok) {
      hangs++;
      if (second.child.exitCode === null) {
        describe(second.child.pid, true);
        const later = await second.wait(hangs === 1 ? 60_000 : 1_000);
        console.log(`later ${later} ${JSON.stringify(second.lines)}`);
      }
    }
  }
  times.sort((a, b) => a - b);
  const text = `starts ${n}, without started ${hangs}, ms median ${times[times.length >> 1]} max ${times.at(-1)}`;
  console.log(text);
  console.log(`::notice title=sweep::${text}`);
}

if (mode === "suspended") {
  await clean(true);
  const first = start();
  console.log("first", await first.wait(60_000), first.lines);
  const held = browsers();
  for (const { pid } of held) withProcess(pid, (handle) => nt.NtSuspendProcess(handle));
  kill(first.child.pid);
  await first.child.exited;
  const second = start();
  const ok = await second.wait(12_000);
  console.log(`suspended browser ${JSON.stringify(held)}: second started ${ok} exit ${second.child.exitCode} ${JSON.stringify(second.lines)}`);
  describe(second.child.pid, true);
  for (const { pid } of held) withProcess(pid, (handle) => nt.NtResumeProcess(handle));
  const after = await second.wait(12_000);
  console.log(`::notice title=suspended::started ${ok} within 12 s, after the resume ${after} ${JSON.stringify(second.lines)}`);
}

if (mode === "ended") {
  for (const wait of [0, 50, 150, 300, 600]) {
    await clean(true);
    const only = start();
    const limit = performance.now() + 20_000;
    let found: Proc[] = [];
    while (performance.now() < limit && (found = browsers()).length === 0) await Bun.sleep(5);
    await Bun.sleep(wait);
    for (const { pid } of found) kill(pid);
    const ok = await only.wait(10_000);
    console.log(`::notice title=browser ended after ${wait} ms::started ${ok} exit ${only.child.exitCode} ${JSON.stringify(only.lines)}`);
    if (!ok && only.child.exitCode === null) describe(only.child.pid, true);
  }
}

const suspend = (pid: number) => withProcess(pid, (handle) => nt.NtSuspendProcess(handle));
const resume = (pid: number) => withProcess(pid, (handle) => nt.NtResumeProcess(handle));
const browserOf = async (pid: number) => {
  for (const limit = performance.now() + 20_000; performance.now() < limit; await Bun.sleep(5)) {
    const own = webviews().find(({ parent }) => parent === pid);
    if (own) return own.pid;
  }
  return 0;
};
const say = (title: string, text: string) => console.log(`::notice title=${title}::${text}`);
const held = async (args: string[] = []) => {
  await clean(false);
  const hanging = start(args);
  const browser = await browserOf(hanging.child.pid);
  suspend(browser);
  const ok = await hanging.wait(5_000);
  return { hanging, browser, ok };
};

if (mode === "click") {
  const { hanging, browser, ok } = await held(["--background"]);
  for (const args of [[], ["--background"], ["ownmcp://settings"]]) {
    const second = start(args);
    const at = performance.now();
    const code = await Promise.race([second.child.exited, Bun.sleep(12_000).then(() => "none")]);
    say(`second start ${JSON.stringify(args)} while the first hangs (started ${ok})`, `exit ${code} after ${Math.round(performance.now() - at)} ms ${JSON.stringify(second.lines)}, first ${JSON.stringify(hanging.lines)}, apps ${processes().filter(({ name }) => name === "ownmcp-desktop.exe").length}`);
  }
  kill(hanging.child.pid);
  await hanging.child.exited;
  const again = start();
  const early = await again.wait(5_000);
  kill(browser);
  const later = await again.wait(12_000);
  say("suspended browser, hanging app gone, new start", `started ${early} while the browser is suspended, ${later} after its end ${JSON.stringify(again.lines)}`);
  kill(again.child.pid);
  await again.child.exited;
  const last = start();
  say("start after both are gone", `${await last.wait(12_000)} ${JSON.stringify(last.lines)}`);
}

if (mode === "recipe") {
  const how = process.argv[4];
  const results: string[] = [];
  for (const wait of [100, 125, 150, 175, 200, 225, 250, 275, 300, 325]) {
    await clean(false);
    const only = start(process.argv.slice(5));
    const browser = await browserOf(only.child.pid);
    await Bun.sleep(wait);
    if (how === "hold") {
      suspend(browser);
      await Bun.sleep(1_500);
    }
    const before = only.lines.length > 0;
    kill(browser);
    const ok = await only.wait(4_000);
    const ended = only.child.exitCode;
    let more = "";
    if (!ok) {
      kill(only.child.pid);
      await only.child.exited;
      const again = start();
      more = ` then ${await again.wait(8_000)} ${again.lines[0] ?? ""}`;
    }
    results.push(`${wait}: ${before ? "stood before" : ok ? "recovers" : `exit ${ended} ${JSON.stringify(only.lines)}`}${more}`);
  }
  say(`browser ended, ${process.argv.slice(4).join(" ")}`, results.join(", "));
}

if (mode === "slow") {
  for (const [percent, fresh] of [[100, true], [25, true], [10, true], [5, true], [5, false], [2.5, true]] as const) {
    await clean(fresh);
    const job = kernel.CreateJobObjectW(null, null);
    const rate = Buffer.alloc(8);
    rate.writeUInt32LE(5, 0);
    rate.writeUInt32LE(percent * 100, 4);
    const set = kernel.SetInformationJobObject(job, 15, ptr(rate), 8);
    const only = start();
    let joined = 0;
    withProcess(only.child.pid, (handle) => (joined = kernel.AssignProcessToJobObject(job, handle)));
    const ok = await only.wait(100_000);
    say(`first start with ${percent} % of ${navigator.hardwareConcurrency} cores, new profile ${fresh}`, `limited ${set} ${joined}, started ${ok} ${only.lines.find((line) => line.endsWith(": started"))}`);
  }
}

const shows = async (open: boolean, ms: number) => {
  for (const limit = performance.now() + ms; performance.now() < limit; await Bun.sleep(50)) if (!!message() === open) return true;
  return false;
};
if (mode === "refused") {
  fs.mkdirSync("no-runtime", { recursive: true });
  const refused = async () => {
    await clean(false);
    const first = start([], { WEBVIEW2_BROWSER_EXECUTABLE_FOLDER: path.resolve("no-runtime") });
    const shown = await shows(true, 60_000);
    return { first, shown };
  };
  const report = (name: string, works: boolean, text: string) => console.log(`::${works ? "notice" : "warning"} title=${name}::${works ? "works" : "FAILS"}, ${text}`);
  {
    const { first, shown } = await refused();
    const posted = user.PostMessageW(message(), 0x10, 0, 0);
    const code = await Promise.race([first.child.exited, Bun.sleep(10_000).then(() => "none")]);
    const again = start();
    const ok = await again.wait(60_000);
    report("start after the closed message", shown && code === 1 && ok, `message ${shown}, closed ${posted}, first exit ${code} ${JSON.stringify(first.lines)}, next started ${ok} ${JSON.stringify(again.lines)}`);
  }
  for (const args of [[], ["ownmcp://settings"]]) {
    const { first, shown } = await refused();
    const at = performance.now();
    const click = start(args);
    const ok = await click.wait(30_000);
    report(`click ${JSON.stringify(args)} while the message is open`, shown && ok, `message ${shown}, first alive ${first.child.exitCode === null}, click started ${ok} exit ${click.child.exitCode} after ${Math.round(performance.now() - at)} ms ${JSON.stringify(click.lines)}, first ${JSON.stringify(first.lines)}`);
  }
}

if (mode === "drill") {
  const limited = process.argv[4] === "limit";
  const env = { OWNMCP_TEST_WINDOW_WITHIN_MS: limited ? "8000" : "600000" };
  const count = { hang: 0, failed: 0, refused: 0, stands: 0, second: 0, never: 0 };
  const rows: string[] = [];
  for (const args of [[], ["--background"]])
    for (const wait of [100, 125, 150, 175, 200, 225, 250, 275, 300, 325]) {
      await clean(false);
      const only = start(args, env);
      const browser = await browserOf(only.child.pid);
      await Bun.sleep(wait);
      const before = only.lines.length > 0;
      kill(browser);
      const has = (text: string) => only.lines.some((line) => line.includes(text));
      for (const end = performance.now() + (limited ? 28_000 : 8_000); performance.now() < end && !has(": started") && !has("OwnMCP cannot start"); ) await Bun.sleep(20);
      const refused = has("OwnMCP cannot start");
      const late = has("WindowLate");
      const failed = has("WindowFailed");
      const stands = has(": started");
      if (refused) count.refused++;
      else if (failed) count.failed++;
      else if (late || !stands) count.hang++;
      else count.stands++;
      if ((late || failed) && stands) count.second++;
      if (late && !stands) count.never++;
      rows.push(`${args[0] ?? "foreground"} ${wait}: ${refused ? "refused" : failed ? (stands ? "error, second start stands" : "error, second start does not stand") : late ? (stands ? "hang, second start stands" : "hang, second start does not stand") : stands ? (before ? "stood before" : "recovers") : "hang"}`);
    }
  console.log(rows.join("\n"));
  say(`drill ${limited ? "with" : "without"} the limit`, `${JSON.stringify(count)} of ${rows.length}: ${rows.join(", ")}`);
}
if (mode === "patience") {
  const env = { OWNMCP_TEST_WINDOW_WITHIN_MS: "600000" };
  const alive = (pid: number) => processes().some((one) => one.pid === pid);
  const watch = async (title: string, only: ReturnType<typeof start>, browser: number) => {
    const at = performance.now();
    let gone = "never";
    while (performance.now() - at < 120_000 && !only.lines.some((line) => line.endsWith(": started")) && only.child.exitCode === null) {
      if (gone === "never" && !alive(browser)) gone = `${Math.round(performance.now() - at)} ms`;
      await Bun.sleep(50);
    }
    say(title, `watched ${Math.round(performance.now() - at)} ms, exit ${only.child.exitCode}, the first browser is gone after ${gone}, ${JSON.stringify(only.lines)}`);
  };
  for (const early of [false, true]) {
    await clean(false);
    const first = start([], env);
    const browser = await browserOf(first.child.pid);
    if (early) while (!fs.existsSync(path.join(data, "EBWebView", "lockfile"))) await Bun.sleep(1);
    else await first.wait(60_000);
    suspend(browser);
    kill(first.child.pid);
    await first.child.exited;
    await watch(`start beside a suspended browser of an app that ${early ? "never stood" : "stood"}`, start([], env), browser);
  }
  {
    await clean(false);
    const only = start([], env);
    const browser = await browserOf(only.child.pid);
    while (!fs.existsSync(path.join(data, "EBWebView", "lockfile"))) await Bun.sleep(1);
    suspend(browser);
    await watch("start whose own browser is suspended", only, browser);
  }
  for (const wait of [250, 275, 300, 325, 250, 275, 300, 325]) {
    await clean(false);
    const only = start([], env);
    const browser = await browserOf(only.child.pid);
    await Bun.sleep(wait);
    kill(browser);
    if ((await only.wait(8_000)) || only.child.exitCode !== null || only.lines.some((line) => line.includes("OwnMCP cannot start"))) continue;
    await watch(`start whose browser ended after ${wait} ms`, only, browser);
    break;
  }
}

if (mode === "again") {
  const env = { OWNMCP_TEST_WINDOW_WITHIN_MS: "600000" };
  for (const waits of [false, true]) {
    const rows: Record<string, number> = {};
    for (let i = 0; i < 25; i++) {
      await clean(false);
      const first = start(["--background"], env);
      await first.wait(60_000);
      Bun.spawnSync(["taskkill.exe", "/F", "/T", "/PID", String(first.child.pid)]);
      const left = webviews().length;
      while (waits && webviews().length > 0) await Bun.sleep(20);
      const second = start(["--background"], env);
      const ok = await second.wait(15_000);
      const row = `${ok ? "stands" : second.child.exitCode === null ? "hangs" : `exit ${second.child.exitCode} ${second.lines.join(" ")}`.replace(/\d+: /g, "")}, browsers left ${left > 0}`;
      rows[row] = (rows[row] ?? 0) + 1;
    }
    say(`start right after the end of the app, waits for its browsers ${waits}`, JSON.stringify(rows));
  }
}

await clean(false);
process.exit(0);
