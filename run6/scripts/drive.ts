import fs from "node:fs";
import path from "node:path";
import { Effect, Layer, Logger, ManagedRuntime } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../fixtures/site/site.ts";
import { shownWindows } from "../packages/browser/test/user-windows-win32.ts";
import { clientOrigin, inFront, lockTimeout, rectOf, topAt, user } from "./win.ts";

const [scenario = "own", roundsText = "5"] = process.argv.slice(2);
const rounds = Number(roundsText);
const installed = path.join(process.env.LOCALAPPDATA ?? "", "OwnMCP");
const out = path.join(import.meta.dir, "out");
fs.mkdirSync(out, { recursive: true });
const rows: Array<Record<string, unknown>> = [];
const say = (row: Record<string, unknown>) => {
  rows.push(row);
  console.log(JSON.stringify(row));
  fs.writeFileSync(path.join(out, `${scenario}.json`), JSON.stringify(rows, null, 1));
};

const until = async <A>(what: string, ms: number, find: () => Promise<A | undefined> | A | undefined): Promise<A> => {
  const deadline = Date.now() + ms;
  for (;;) {
    const found = await Promise.resolve(find()).catch(() => undefined);
    if (found !== undefined && found !== false) return found;
    if (Date.now() > deadline) {
      await diagnosed(what);
      throw new Error(`${what} did not happen within ${ms} ms.`);
    }
    await Bun.sleep(50);
  }
};

type Row = { readonly pid: number; readonly parent: number; readonly name: string; readonly line: string };

const processes = (): ReadonlyArray<Row> => {
  const ran = Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Process | Select-Object @{n='pid';e={$_.ProcessId}},@{n='parent';e={$_.ParentProcessId}},@{n='name';e={$_.Name}},@{n='line';e={[string]$_.CommandLine}} | ConvertTo-Json -Compress"]);
  return JSON.parse(ran.stdout.toString());
};

let inPage: ((expression: string) => Promise<any>) | undefined;

const diagnosed = async (what: string) => {
  const shot = path.join(out, `${scenario}-${Date.now()}.png`);
  Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b = New-Object Drawing.Bitmap 1024,768; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${shot}')`]);
  say({
    missing: what,
    follow: await inPage?.("front.follow()"),
    joined: await inPage?.("front.join()"),
    engineLog: engineLog(),
    processes: processes().filter(({ name }) => /chrome|ownmcp/.test(name)).map(({ pid, parent, name, line }) => [pid, parent, name, line.slice(0, 160)]).filter(([, , , line]) => !String(line).includes("--type=")),
    windows: shownWindows().map(({ owner, details }) => ({ owner, ...details() })),
    lines: lines.slice(-20),
  });
};

const site = ManagedRuntime.make(Layer.merge(layerWith({ ports: fixedPorts }), Logger.layer([])));
say({ site: (await site.runPromise(Effect.map(FixtureSite, ({ origin }) => origin))), lockTimeout: lockTimeout(), screen: [user.GetSystemMetrics(0), user.GetSystemMetrics(1)] });

const lines: Array<string> = [];
const read = async (name: string, stream: ReadableStream<Uint8Array>) => {
  for await (const chunk of stream.pipeThrough(new TextDecoderStream())) {
    lines.push(...chunk.split(/\r?\n/).filter((line) => line !== "").map((line) => `${name}: ${line}`));
    fs.writeFileSync(path.join(out, `${scenario}.log`), lines.join("\n"));
  }
};

const launch = (shell: string) => {
  const child = Bun.spawn([shell], { stdin: "ignore", stdout: "ignore", stderr: "pipe" });
  void read("app", child.stderr);
  return child;
};

const engineLog = () => {
  const file = path.join(process.env.LOCALAPPDATA ?? "", "dev.ownmcp.desktop", "logs", "engine.log");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").slice(-6) : [`no ${file}`];
};

let engine = 0;
let shell = path.join(installed, "ownmcp-desktop.exe");
let earlier: Bun.Subprocess | undefined;
if (scenario === "earlier") {
  const started = Bun.spawn([path.join(installed, "ownmcp-engine.exe"), "daemon"], { stdin: "ignore", stdout: "ignore", stderr: "pipe" });
  void read("earlier engine", started.stderr);
  earlier = started;
  engine = started.pid;
  await until("The start of the earlier engine", 60_000, () => lines.some((line) => line.includes("listening on")) || undefined);
  const plain = launch(shell);
  await Bun.sleep(25_000);
  const own = processes().filter(({ parent, name }) => parent === plain.pid && name === "ownmcp-engine.exe").map(({ pid }) => pid);
  say({ check: "the shipped app beside an earlier engine", ownEngines: own, earlierLives: started.exitCode === null, log: engineLog() });
  plain.kill();
  await plain.exited;
  lines.splice(0);
  await Bun.sleep(3_000);
  const later = path.join(process.env.RUNNER_TEMP ?? "", "later");
  fs.cpSync(installed, later, { recursive: true });
  fs.copyFileSync(path.join(import.meta.dir, "stand-in.exe"), path.join(later, "ownmcp-engine.exe"));
  shell = path.join(later, "ownmcp-desktop.exe");
}

const app = launch(shell);
await until("The start of the app", 120_000, () => lines.includes("app: started") || undefined);

const evaluate = await until("The page of the app", 60_000, async () => {
  const pages: ReadonlyArray<{ readonly type: string; readonly url: string; readonly webSocketDebuggerUrl: string }> = await (await fetch("http://127.0.0.1:9333/json/list")).json();
  lines.push(`pages: ${JSON.stringify(pages.map(({ type, url }) => [type, url]))}`);
  const page = pages.find(({ type, url }) => type === "page" && url.startsWith("http://tauri.localhost"));
  if (page === undefined) return undefined;
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const waiting = new Map<number, (value: unknown) => void>();
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(String(data));
    waiting.get(answer.id)?.(answer.result?.result?.value ?? answer);
  };
  let id = 0;
  return (expression: string) =>
    new Promise<any>((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
});

inPage = evaluate;

const appWindow = await until("The window of the app", 60_000, () => shownWindows().find((window) => window.owner === app.pid && window.details().width > 300)?.number);
const [screenWidth, screenHeight] = [user.GetSystemMetrics(0), user.GetSystemMetrics(1)];
const coverWidth = Math.floor(screenWidth * 0.55);
user.SetWindowPos(BigInt(appWindow), 0n, screenWidth - 610, 0, 610, screenHeight - 60, 0x0014);
await Bun.sleep(1_000);

const jobEngine = await until("The engine of the app", 60_000, () => processes().find(({ parent, name }) => parent === app.pid && name === "ownmcp-engine.exe")?.pid);
if (scenario === "own") engine = jobEngine;
say({ scenario, app: app.pid, engineBehindThePipe: engine, engineInTheJob: jobEngine, appRect: rectOf(BigInt(appWindow)) });

const run = (...args: ReadonlyArray<string>) => Bun.spawn([process.execPath, ...args], { cwd: import.meta.dir, stdin: "pipe", stdout: "pipe", stderr: "inherit" });

const click = async (x: number, y: number) => {
  await run("person.ts", "click", String(Math.round(x)), String(Math.round(y))).exited;
};

const press = async (index: number) => {
  const { ratio, buttons } = await evaluate("front.places()");
  const origin = clientOrigin(BigInt(appWindow));
  const at = buttons[index];
  const [x, y] = [origin.x + at.x * ratio, origin.y + at.y * ratio];
  if (topAt(Math.round(x), Math.round(y)) !== app.pid) throw new Error(`The button ${index} is covered.`);
  const before = await evaluate("front.log.length");
  await click(x, y);
  await until(`The press on ${index}`, 5_000, async () => ((await evaluate("front.log.length")) === before + 1 ? true : undefined));
};

const otherApp = async () => {
  const child = run("other.ts", "0", "0", String(coverWidth), String(screenHeight - 60));
  const reader = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
  const next = async () => JSON.parse((await reader.read()).value ?? "{}");
  await next();
  await Bun.sleep(300);
  await click(150, 300);
  await until("The other app in front", 5_000, () => (inFront().pid === child.pid ? true : undefined));
  return {
    pid: child.pid,
    tries: async () => {
      child.stdin.write("try\n");
      await child.stdin.flush();
      return next();
    },
    close: async () => {
      child.kill();
      await child.exited;
    },
  };
};

let chrome = 0;
let chromeWindow = 0n;
const placeOf = (pid: number, other: number) => (pid === chrome ? "sign-in window" : pid === app.pid ? "app" : pid === other ? "other app" : `process ${pid}`);

const watched = async (ms: number, other: number) => {
  const started = performance.now();
  const seen: Array<{ readonly at: number; readonly front: string }> = [];
  while (performance.now() - started < ms) {
    const front = placeOf(inFront().pid, other);
    if (seen.at(-1)?.front !== front) seen.push({ at: Math.round(performance.now() - started), front });
    await Bun.sleep(20);
  }
  return seen;
};

const windowOpened = () =>
  until("The sign-in window", 90_000, () => {
    const browsers = new Set(processes().filter(({ parent, name, line }) => parent === engine && name === "chrome.exe" && !line.includes("--type=")).map(({ pid }) => pid));
    const window = shownWindows().find(({ owner, details }) => browsers.has(owner) && details().width > 100);
    if (window === undefined) return undefined;
    chrome = window.owner;
    chromeWindow = BigInt(window.number);
    return true;
  });

const cancelled = async () => {
  await evaluate("front.cancel()");
  await until("The end of the sign-in window", 30_000, () => (shownWindows().some(({ owner }) => owner === chrome) ? undefined : true));
  await Bun.sleep(1_500);
};

await until("The first answer of the engine", 60_000, async () => {
  const answer = await evaluate("front.join()");
  if (answer?.attempt === undefined) {
    lines.push(`join: ${JSON.stringify(answer)}`);
    await Bun.sleep(1_000);
    return undefined;
  }
  return true;
});
await windowOpened();
say({ chrome, line: processes().find(({ pid }) => pid === chrome)?.line.slice(0, 120) });
await cancelled();

const start = async (index: number, name: string, round: number) => {
  const other = await otherApp();
  const pressed = performance.now();
  await press(index);
  const appInFront = inFront().pid === app.pid;
  const known = new Set(shownWindows().map(({ number }) => number));
  let opened: number | undefined;
  const seen: Array<{ readonly at: number; readonly pid: number }> = [];
  while (performance.now() - pressed < 60_000) {
    const { pid } = inFront();
    if (seen.at(-1)?.pid !== pid) seen.push({ at: Math.round(performance.now() - pressed), pid });
    if (opened === undefined && shownWindows().some(({ number, owner, details }) => !known.has(number) && owner !== app.pid && details().title.includes("Chrome"))) opened = Math.round(performance.now() - pressed);
    if (opened !== undefined && performance.now() - pressed > opened + 4_000) break;
    await Bun.sleep(20);
  }
  await windowOpened();
  const front = inFront().pid;
  say({ row: name, round, appInFront, openedAfter: opened, inFront: front === chrome, front: placeOf(front, other.pid), seen: seen.map(({ at, pid }) => ({ at, front: placeOf(pid, other.pid) })), page: await evaluate("front.log.at(-1)") });
  await other.close();
};

type Beside = "nothing" | "moves" | "clicks" | "tries";

const raise = async (index: number, delay: number, name: string, round: number, beside: Beside = "nothing") => {
  const rect = rectOf(chromeWindow);
  const other = await otherApp();
  const covered = topAt(200, 300) === other.pid;
  await press(index);
  const appInFront = inFront().pid === app.pid;
  const watching = watched(delay + 4_000, other.pid);
  let detail: unknown;
  if (beside === "moves") await run("person.ts", "move", "0", "0", "1500").exited;
  if (beside === "clicks") {
    await Bun.sleep(1_000);
    await click(150, 300);
    detail = { otherInFront: inFront().pid === other.pid };
  }
  if (beside === "tries") {
    await Bun.sleep(1_000);
    detail = await other.tries();
  }
  const seen = await watching;
  const front = inFront().pid;
  say({ row: name, round, covered, appInFront, inFront: front === chrome, front: placeOf(front, other.pid), seen, detail, rect, page: await evaluate("front.log.at(-1)") });
  await other.close();
};

for (let round = 1; round <= rounds; round += 1) {
  await start(1, "start, no right", round);
  await cancelled();
  await start(0, "start, right", round);
  await until("The waiting sign-in", 30_000, async () => ((await evaluate("front.follow()"))?.state === "waiting" ? true : undefined));
  user.SetWindowPos(chromeWindow, 0n, 0, 0, Math.min(coverWidth - 20, 520), 500, 0x0014);
  await Bun.sleep(500);
  await raise(5, 2_000, "raise after 2 s, no right", round);
  await raise(2, 2_000, "raise after 2 s, right", round);
  await raise(6, 10_000, "raise after 10 s, no right", round);
  await raise(3, 10_000, "raise after 10 s, right", round);
  await raise(7, 60_000, "raise after 60 s, no right", round);
  await raise(4, 60_000, "raise after 60 s, right", round);
  await raise(2, 2_000, "raise after 2 s, right, the mouse moves after the press", round, "moves");
  await raise(3, 10_000, "raise after 10 s, right, a click in the other app after the press", round, "clicks");
  await raise(3, 10_000, "raise after 10 s, right, the other app asks for the front in between", round, "tries");
  await raise(8, 2_000, "raise after 2 s, the app asks for the right before a pipe is open", round);
  await cancelled();
}

const names = [...new Set(rows.flatMap(({ row }) => (typeof row === "string" ? [row] : [])))];
const table = names.map((name) => {
  const held = rows.filter(({ row }) => row === name);
  return `| ${scenario} | ${name} | ${held.filter((row) => row.inFront === true).length} of ${held.length} | ${held.map((row) => row.front).join(", ")} |`;
});
const text = ["| Engine | Case | Sign-in window in front | Window in front per round |", "| --- | --- | --- | --- |", ...table].join("\n");
console.log(text);
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY ?? path.join(out, "summary.md"), `${text}\n`);
app.kill();
earlier?.kill();
await site.dispose();
const controls = rows.filter(({ row, inFront }) => typeof row === "string" && row.startsWith("raise") && row.endsWith("no right") && inFront === true);
process.exit(controls.length === 0 ? 0 : 1);
