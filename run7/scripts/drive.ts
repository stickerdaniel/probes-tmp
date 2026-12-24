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
  let rest = "";
  for await (const chunk of stream.pipeThrough(new TextDecoderStream())) {
    const parts = (rest + chunk).split(/\r?\n/);
    rest = parts.pop() ?? "";
    lines.push(...parts.filter((line) => line !== "").map((line) => `${name}: ${line}`));
    fs.writeFileSync(path.join(out, `${scenario}.log`), lines.join("\n"));
  }
};

const launch = (shell: string) => {
  const child = Bun.spawn([shell], { stdin: "ignore", stdout: "ignore", stderr: "pipe", env: { ...process.env, ...(scenario === "any" ? { FRONT_ANY: "1" } : {}) } });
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
if (scenario !== "earlier") engine = jobEngine;
say({ scenario, app: app.pid, engineBehindThePipe: engine, engineInTheJob: jobEngine, appRect: rectOf(BigInt(appWindow)) });

const run = (...args: ReadonlyArray<string>) => Bun.spawn([process.execPath, ...args], { cwd: import.meta.dir, stdin: "pipe", stdout: "pipe", stderr: "inherit" });

const click = async (x: number, y: number) => {
  await run("person.ts", "click", String(Math.round(x)), String(Math.round(y))).exited;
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

const enter = ["key", "13", "28"];
const space = ["key", "32", "57"];
const [right, none] = [2, 5];

type Case = { readonly name: string; readonly index: number; readonly input: ReadonlyArray<string> };

const cases: ReadonlyArray<Case> = [
  { name: "mouse, right", index: right, input: ["click"] },
  { name: "Enter, right", index: right, input: [...enter, "80"] },
  { name: "Space, right", index: right, input: [...space, "80"] },
  { name: "Enter held 1 s, right", index: right, input: [...enter, "1000"] },
  { name: "Enter held 1 s with key repeat, right", index: right, input: [...enter, "1000", "1"] },
  { name: "touch, right", index: right, input: ["touch"] },
  { name: "pen, right", index: right, input: ["pen"] },
  { name: "Enter, no right", index: none, input: [...enter, "80"] },
  { name: "Space, no right", index: none, input: [...space, "80"] },
  { name: "touch, no right", index: none, input: ["touch"] },
  { name: "pen, no right", index: none, input: ["pen"] },
];

const third = run("other.ts", "0", "560", "300", "140", "1");
const thirdReader = third.stdout.pipeThrough(new TextDecoderStream()).getReader();
const thirdSays = async () => JSON.parse((await thirdReader.read()).value ?? "{}");
await thirdSays();
const thirdTries = async () => {
  third.stdin.write("try\n");
  await third.stdin.flush();
  return thirdSays();
};

const engineFronts = () => {
  const file = path.join(process.env.LOCALAPPDATA ?? "", "dev.ownmcp.desktop", "logs", "engine.log");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line.startsWith("engine front ")) : [];
};
const appFronts = () => lines.filter((line) => line.startsWith("app: front "));

const raised = async ({ name, index, input }: Case, round: number) => {
  const other = await otherApp();
  const covered = topAt(200, 300) === other.pid;
  const { ratio, buttons } = await evaluate("front.places()");
  const origin = clientOrigin(BigInt(appWindow));
  const at = (x: number, y: number) => [String(Math.round(origin.x + x * ratio)), String(Math.round(origin.y + y * ratio))] as const;
  let focused: unknown;
  if (input[0] === "key") {
    const [x, y] = at(250, 450);
    await click(Number(x), Number(y));
    await until("The app in front", 5_000, () => (inFront().pid === app.pid ? true : undefined));
    focused = await until("The focus on the button", 5_000, async () => ((await evaluate(`front.focus(${index})`)) === true ? true : undefined));
  }
  const [before, appBefore, engineBefore] = [await evaluate("front.log.length"), appFronts().length, engineFronts().length];
  const watching = watched(8_000, other.pid);
  const person = run("person.ts", ...(input[0] === "key" ? input : [input[0] ?? "", ...at(buttons[index].x, buttons[index].y)]));
  const reached = await until("The press", 4_000, async () => ((await evaluate("front.log.length")) > before ? true : undefined)).then(() => true, () => false);
  const appInFront = inFront().pid === app.pid;
  const tries = [];
  for (let count = 0; count < 3; count += 1) tries.push(await thirdTries());
  const exit = await person.exited;
  const injected = (await person.stdout.text()).trim();
  const seen = await watching;
  const { pid } = inFront();
  const presses = await evaluate(`front.log.slice(${before})`);
  const after = await thirdTries();
  say({
    row: name,
    round,
    reached,
    covered,
    focused,
    appInFront,
    inFront: pid === chrome,
    front: placeOf(pid, other.pid),
    seen,
    exit,
    injected: injected === "" ? undefined : JSON.parse(injected),
    presses: presses.length,
    page: presses.at(-1),
    appAllowed: appFronts().slice(appBefore),
    engineAllowed: engineFronts().slice(engineBefore),
    third: { pid: third.pid, tries, after, everInFront: [...tries, after].some(({ front }) => front === true) || seen.some(({ front }) => front === `process ${third.pid}`) },
  });
  await other.close();
};

for (let round = 1; round <= rounds; round += 1) {
  await evaluate("front.join()");
  await windowOpened();
  await until("The waiting sign-in", 60_000, async () => ((await evaluate("front.follow()"))?.state === "waiting" ? true : undefined));
  user.SetWindowPos(chromeWindow, 0n, 0, 0, Math.min(coverWidth - 20, 520), 500, 0x0014);
  await Bun.sleep(500);
  const turn = (round - 1) % cases.length;
  for (const one of [...cases.slice(turn), ...cases.slice(0, turn)]) await raised(one, round);
  await cancelled();
}
third.kill();

const names = [...new Set(rows.flatMap(({ row }) => (typeof row === "string" ? [row] : [])))];
const table = names.map((name) => {
  const held = rows.filter(({ row }) => row === name);
  const count = (holds: (row: Record<string, any>) => boolean) => `${held.filter(holds).length} of ${held.length}`;
  return `| ${scenario} | ${name} | ${count((row) => row.reached)} | ${count((row) => row.inFront)} | ${count((row) => row.appAllowed.length > 0 && row.appAllowed.every((line: string) => line.startsWith(`app: front ${engine} 1 `)))} | ${count((row) => row.third.everInFront)} |`;
});
const text = ["| Scenario | Input | Press reached the button | Sign-in window in front | The app gave the engine the right | Third process in front |", "| --- | --- | --- | --- | --- | --- |", ...table].join("\n");
console.log(text);
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY ?? path.join(out, "summary.md"), `${text}\n`);
app.kill();
earlier?.kill();
await site.dispose();
process.exit(0);
