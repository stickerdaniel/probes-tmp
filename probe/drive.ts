import fs from "node:fs";
import path from "node:path";
import { Effect, Layer, Logger, ManagedRuntime } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../fixtures/site/site.ts";
import { closeWindowsOf, shownWindows } from "../packages/browser/test/user-windows-win32.ts";
import { clientOrigin, inFront, lockTimeout, rectOf, topAt, user } from "./win.ts";

const [scenario = "show", roundsText = "10", label = scenario, modeText = "{}", asks = "always", variant = "again"] = process.argv.slice(2);
const home = "C:\\front";
fs.mkdirSync(home, { recursive: true });
fs.writeFileSync(path.join(home, "mode.json"), modeText);
const quick = scenario === "starts";
const rounds = Number(roundsText);
const installed = path.join(process.env.LOCALAPPDATA ?? "", "OwnMCP");
const out = path.join(import.meta.dir, "out");
fs.mkdirSync(out, { recursive: true });
const rows: Array<Record<string, unknown>> = [];
const say = (row: Record<string, unknown>) => {
  rows.push(row);
  console.log(JSON.stringify(row));
  fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(rows, null, 1));
};

const until = async <A>(what: string, ms: number, find: () => Promise<A | undefined> | A | undefined): Promise<A> => {
  const deadline = Date.now() + ms;
  for (;;) {
    const found = await Promise.resolve(find()).catch(() => undefined);
    if (found !== undefined && found !== null && found !== false) return found;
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
  const shot = path.join(out, `${label}-${Date.now()}.png`);
  Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b = New-Object Drawing.Bitmap 1024,768; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${shot}')`]);
  say({
    missing: what,
    page: await inPage?.("front.state()"),
    events: await inPage?.("front.events.slice(-30)"),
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
    fs.writeFileSync(path.join(out, `${label}.log`), lines.join("\n"));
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

const enginesSince = (since: number) =>
  fs
    .readdirSync(home)
    .filter((name) => /^engine-[\d-]+\.jsonl$/.test(name))
    .map((name) => fs.readFileSync(path.join(home, name), "utf8").split("\n").filter((line) => line !== "").map((line) => JSON.parse(line)))
    .filter(([start]) => start?.at >= since)
    .sort(([left], [right]) => left.at - right.at);
const launchedAt = Date.now();
let engine = 0;
const shell = path.join(installed, "ownmcp-desktop.exe");
const app = launch(shell);
await until("The start of the app", 120_000, () => lines.includes("app: started") || undefined);

const ask = await until("The page of the app", 60_000, async () => {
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
    waiting.get(answer.id)?.(answer.error === undefined && answer.result?.exceptionDetails === undefined ? (answer.result?.result?.value ?? null) : answer);
  };
  let id = 0;
  return (asked: { readonly expression: string } | { readonly method: string; readonly params: object }) =>
    new Promise<any>((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      socket.send(JSON.stringify("method" in asked ? { id, ...asked } : { id, method: "Runtime.evaluate", params: { expression: asked.expression, awaitPromise: true, returnByValue: true } }));
    });
});

const evaluate = (expression: string) => ask({ expression });

inPage = evaluate;

const appWindow = await until("The window of the app", 60_000, () => shownWindows().find((window) => window.owner === app.pid && window.details().width > 300)?.number);
const [screenWidth, screenHeight] = [user.GetSystemMetrics(0), user.GetSystemMetrics(1)];
const coverWidth = Math.floor(screenWidth * 0.55);
user.SetWindowPos(BigInt(appWindow), 0n, screenWidth - 610, 0, 610, screenHeight - 60, 0x0014);
await Bun.sleep(1_000);

const jobEngine: number = await until("The engine of the app", 60_000, () => enginesSince(launchedAt).at(-1)?.[0]?.pid);
engine = jobEngine;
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
const placeOf = (pid: number, other: number) => (pid === chrome ? "sign-in window" : pid === app.pid ? "app" : pid === third?.pid ? "third process" : pid === other ? "other app" : `process ${pid}`);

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

await ask({ method: "Page.addScriptToEvaluateOnNewDocument", params: { source: fs.readFileSync(path.join(import.meta.dir, "watch.js"), "utf8") } });
await ask({ method: "Page.enable", params: {} });
await evaluate("location.reload()");

const available = (name: string, ms = 60_000) => until(`The button ${name}`, ms, async () => ((await evaluate(`front.has(${JSON.stringify(name)})`)) === true ? true : undefined));
const chosen = async (name: string) => {
  await available(name);
  await evaluate(`front.press(${JSON.stringify(name)})`);
};

await available("Add account", 120_000);
say({ page: await evaluate("front.state()") });

const alone = scenario === "first" || quick || scenario === "after";
const third = alone ? undefined : run("other.ts", "0", "560", "300", "140", "1");
const thirdReader = third?.stdout.pipeThrough(new TextDecoderStream()).getReader();
const thirdSays = async () => JSON.parse((await thirdReader?.read())?.value ?? "{}");
await thirdSays();
const thirdStarts = async () => {
  if (third === undefined) return;
  third.stdin.write(asks === "always" ? "start\n" : `ask ${app.pid} 0 ${asks}\n`);
  await third.stdin.flush();
};
const thirdStops = async (): Promise<{ readonly tries: number; readonly answered: number; readonly front: number }> => {
  if (third === undefined) return { tries: 0, answered: 0, front: 0 };
  if (asks !== "always") {
    const once = await thirdSays();
    return { tries: 1, ...once, soon: placeOf(once.soon, 0), after200: placeOf(once.front, 0), front: once.front === third.pid || once.soon === third.pid ? 1 : 0 };
  }
  third.stdin.write("stop\n");
  await third.stdin.flush();
  return thirdSays();
};

const engineFronts = () => {
  const file = path.join(process.env.LOCALAPPDATA ?? "", "dev.ownmcp.desktop", "logs", "engine.log");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line.startsWith("engine front ")) : [];
};
const appFronts = () => lines.filter((line) => line.startsWith("app: front "));

const inputs = { mouse: ["click"], Space: ["key", "32", "57", "80"], Enter: ["key", "13", "28", "80"], "Enter held 1 s with key repeat": ["key", "13", "28", "1000", "1"], Tab: ["key", "9", "15", "40"] } as const;

type Input = keyof typeof inputs;

type Case = { readonly row: string; readonly round: number; readonly button: string; readonly input: Input; readonly way: "pointer" | "script" | "Tab"; readonly opens: boolean };

const screenOf = ({ x, y, ratio }: { readonly x: number; readonly y: number; readonly ratio: number }) => {
  const origin = clientOrigin(BigInt(appWindow));
  return [Math.round(origin.x + x * ratio), Math.round(origin.y + y * ratio)] as const;
};

const comeTo = async (button: string, way: Case["way"]) => {
  if (way === "pointer") return { tabs: 0, path: [] };
  const [x, y] = screenOf(await evaluate("front.neutral()"));
  if (topAt(x, y) !== app.pid) throw new Error("The neutral place of the app is covered.");
  await click(x, y);
  await until("The app in front", 5_000, () => (inFront().pid === app.pid ? true : undefined));
  if (way === "script") {
    await until("The focus on the button", 5_000, async () => ((await evaluate(`front.focus(${JSON.stringify(button)})`)) === true ? true : undefined));
    return { tabs: 0, path: [] };
  }
  await until("The focus of the page", 5_000, async () => ((await evaluate("document.hasFocus()")) === true ? true : undefined));
  const path = [await evaluate("front.active()")];
  for (let tabs = 1; tabs <= 12; tabs += 1) {
    await run("person.ts", ...inputs.Tab).exited;
    await Bun.sleep(60);
    path.push(await evaluate("front.active()"));
    if (await evaluate(`front.isOn(${JSON.stringify(button)})`)) return { tabs, path };
  }
  await diagnosed(`The way with Tab to ${button}`);
  return { tabs: undefined, path };
};

const newWindows = (known: ReadonlySet<number>) => shownWindows().filter(({ number, owner, details }) => !known.has(number) && owner !== app.pid && details().title.includes("Google Chrome"));

const measured = async ({ row, round, button, input, way, opens }: Case) => {
  await available(button);
  const other = await otherApp();
  const covered = opens ? undefined : topAt(200, 300) === other.pid;
  const came = await comeTo(button, way);
  const known = new Set(shownWindows().map(({ number }) => number));
  const ipc = await evaluate("front.ipc.length");
  const [events, requests, appBefore, engineBefore] = [await evaluate("front.events.length"), await evaluate("front.requests.length"), appFronts().length, engineFronts().length];
  const started = performance.now();
  const passed = () => Math.round(performance.now() - started);
  let place: readonly number[] = [];
  if (input === "mouse") {
    place = screenOf(await evaluate(`front.place(${JSON.stringify(button)})`));
    if (topAt(place[0] ?? 0, place[1] ?? 0) !== app.pid) throw new Error(`The button ${button} is covered.`);
  }
  await thirdStarts();
  const person = run("person.ts", ...inputs[input], ...place.map(String));
  const seen: Array<{ readonly at: number; readonly pid: number }> = [];
  const windows = new Map<number, number>();
  const label = button === "plain" ? "plain" : `dialog: ${button}`;
  const clicked = async () => (await evaluate(`front.events.slice(${events})`)).filter(({ kind, target }: { readonly kind: string; readonly target: string }) => kind === "click" && target === label).length;
  const limit = opens ? 90_000 : 2_500;
  let lookedAt = 0;
  let reached = false;
  let ended = false;
  for (;;) {
    const { pid } = inFront();
    if (seen.at(-1)?.pid !== pid) seen.push({ at: passed(), pid });
    if (opens) for (const { number } of newWindows(known)) if (!windows.has(number)) windows.set(number, passed());
    if ((!reached || opens) && passed() - lookedAt > 500) {
      lookedAt = passed();
      reached = (await clicked()) > 0;
    }
    if (opens && reached && passed() > 5_000 && passed() - lookedAt < 25) ended = String(await evaluate("front.title()")).includes("did not finish");
    if (ended && windows.size === 0) break;
    const [firstWindow] = windows.values();
    if (opens && firstWindow !== undefined && passed() > firstWindow + (quick ? 300 : 4_000)) break;
    if (opens && !reached && passed() > 6_000) break;
    if (passed() > limit) break;
    await Bun.sleep(20);
  }
  const rival = await thirdStops();
  await person.exited;
  const keyboard = (await person.stdout.text()).trim();
  const clicks = await clicked();
  if (clicks === 0) await diagnosed(`The click on ${button}, ${row}, round ${round}`);
  if (opens && windows.size > 0 && quick) chrome = newWindows(known)[0]?.owner ?? 0;
  else if (opens && windows.size > 0) await windowOpened();
  const { pid } = inFront();
  const sent = await evaluate(`front.requests.slice(${requests}).map(({ text }) => text)`);
  const forms = sent.flatMap((text: string) => text.split("\n").filter((line) => line.includes("account connect"))).map((line: string) => /"form":"(\w+)"/.exec(line)?.[1] ?? "start");
  const browsers = opens && (!quick || windows.size === 0) ? processes().filter(({ parent, name, line }) => parent === engine && name === "chrome.exe" && !line.includes("--type=")).length : undefined;
  say({
    row,
    round,
    covered,
    ...came,
    clicks,
    inFront: chrome !== 0 && pid === chrome,
    front: placeOf(pid, other.pid),
    seen: seen.map(({ at, pid }) => ({ at, front: placeOf(pid, other.pid) })),
    windows: opens ? [...windows.values()] : undefined,
    browsers,
    starts: forms.filter((form: string) => form === "start").length,
    presents: forms.filter((form: string) => form === "present").length,
    cancels: forms.filter((form: string) => form === "cancel").length,
    title: await evaluate("front.title()"),
    ipc: await evaluate(`front.ipc.slice(${ipc})`),
    keyboard: keyboard === "" ? undefined : JSON.parse(keyboard),
    events: await evaluate(`front.events.slice(${events}, ${events} + 60)`),
    appAllowed: appFronts().slice(appBefore),
    engineAllowed: engineFronts().slice(engineBefore),
    third: { ...rival, everInFront: rival.front > 0 || rival.answered > 0 || seen.some((one) => one.pid === third?.pid) },
  });
  await other.close();
  return windows.size;
};

const opened = async () => {
  for (let tried = 0; tried < 3; tried += 1) {
    const start = await until("A button that starts", 30_000, async () => ((await evaluate(`["Connect", "Try again"].find((name) => front.has(name)) ?? null`)) as string | null) ?? undefined);
    await evaluate(`front.press(${JSON.stringify(start)})`);
    await Bun.sleep(500);
    const shown = await until("The end of the start", 90_000, async () => ((await evaluate(`front.has("Show the window") ? "waiting" : String(front.title()).includes("did not finish") ? "ended" : null`)) as string | null) ?? undefined);
    if (shown === "waiting") return windowOpened();
    say({ note: "a start by script opened no window", ipc: await evaluate("front.ipc.slice(-6)") });
  }
  throw new Error("Three starts by script opened no window.");
};

const windowGone = async () => {
  await until("The end of the sign-in window", 40_000, () => (shownWindows().some(({ owner }) => owner === chrome) ? undefined : true));
  await Bun.sleep(quick ? 200 : 1_000);
};

const cancelled = async () => {
  await chosen("Cancel");
  await windowGone();
  chrome = 0;
};

const data = path.join(process.env.LOCALAPPDATA ?? "", "dev.ownmcp.desktop");
const folders = () => {
  const place = path.join(data, "browser");
  return fs.existsSync(place) ? fs.readdirSync(place).map((name) => ({ name: name.slice(0, 24), holds: fs.readdirSync(path.join(place, name)) })) : [];
};
const state = async (when: string) =>
  say({
    after: when,
    at: Date.now(),
    page: await evaluate("front.state()"),
    buttons: await evaluate("front.buttons()"),
    folders: folders(),
    engines: enginesSince(launchedAt).map(([start]) => start.pid),
    chromes: processes()
      .filter(({ name, line }) => name === "chrome.exe" && !line.includes("--type="))
      .map(({ pid, parent, line }) => ({ pid, parent, folder: /browser[\\/]+([0-9a-f]{0,24})/.exec(line)?.[1] ?? line.slice(0, 200) })),
    engineProcesses: processes().filter(({ name }) => name === "ownmcp-engine.exe").map(({ pid, parent }) => ({ pid, parent })),
    windows: shownWindows().map(({ owner, details }) => ({ owner, title: details().title })).filter(({ title }) => title.includes("Google Chrome")),
  });

const startButton = () => until("A button that starts", 10_000, async () => ((await evaluate(`["Connect", "Try again"].find((name) => front.has(name)) ?? null`)) as string | null) ?? undefined);

const aftermath = async (how: string) => {
  await state("the sign-in did not finish");
  if (how === "wait")
    for (let waited = 5; waited <= 30; waited += 5) {
      await Bun.sleep(5_000);
      await state(`${waited} s later, nobody clicked`);
    }
  if (how === "reopen") {
    await chosen("Close");
    await Bun.sleep(1_500);
    await state("the dialog is closed");
    const next = (await evaluate(`["Continue", "Add account"].find((name) => front.has(name)) ?? null`)) as string | null;
    if (next !== null) {
      await chosen(next);
      await Bun.sleep(1_000);
      await state(`${next} opened the dialog`);
    }
  }
  if (how !== "wait") {
    const button = await startButton().catch(() => undefined);
    if (button !== undefined) {
      await measured({ row: `second click, on ${button}, ${how}`, round: rounds, button, input: "mouse", way: "pointer", opens: true });
      await state("after the second click");
    }
  }
  if (await evaluate(`front.has("Cancel")`)) {
    await chosen("Cancel");
    await Bun.sleep(6_000);
    await state("after Cancel");
  }
};

if (scenario === "starts") {
  await chosen("Add account");
  if ((await measured({ row: "Connect, mouse, first start of the app", round: rounds, button: "Connect", input: "mouse", way: "pointer", opens: true })) === 0) await aftermath("again");
  else await cancelled();
} else if (scenario === "after") {
  say({ foldersAtStart: folders() });
  await chosen("Add account");
  const shown = await measured({ row: `Connect, mouse, engine held ${modeText}`, round: rounds, button: "Connect", input: "mouse", way: "pointer", opens: true });
  say({ windowsOfTheHeldStart: shown });
  await aftermath(variant);
} else if (scenario === "once") {
  for (const sign of ["first", "second"]) {
    if (sign === "second" && asks !== "100") break;
    await chosen("Add account");
    if ((await measured({ row: `${sign} sign-in, engine ${modeText}, third asks ${asks}`, round: rounds, button: "Connect", input: "mouse", way: "pointer", opens: true })) === 0) break;
    await cancelled();
  }
} else if (scenario === "first") {
  await chosen("Add account");
  await measured({ row: "Connect, mouse, first start of the app, no third process", round: rounds, button: "Connect", input: "mouse", way: "pointer", opens: true });
  await cancelled();
} else if (scenario === "calls") {
  for (const calls of [2, 3])
    for (let round = 1; round <= rounds; round += 1) {
      const answers: ReadonlyArray<string> = await evaluate(`front.burst(${calls})`);
      say({ calls, round, opened: answers.filter((answer) => answer === "open").length, others: answers.filter((answer) => answer !== "open") });
      await Bun.sleep(30);
    }
} else if (scenario === "open") {
  const ways: ReadonlyArray<readonly [Input, Case["way"]]> = [["mouse", "pointer"], ["Enter", "Tab"], ["Enter held 1 s with key repeat", "Tab"]];
  for (let round = 1; round <= rounds; round += 1)
    for (const [input, way] of ways) {
      await chosen("Add account");
      if ((await measured({ row: `Connect, ${input}`, round, button: "Connect", input, way, opens: true })) === 0) await opened();
      await available("Show the window");
      closeWindowsOf(chrome);
      await windowGone();
      if ((await measured({ row: `Try again, ${input}`, round, button: "Try again", input, way, opens: true })) === 0) await opened();
      await cancelled();
    }
} else {
  await chosen("Add account");
  await opened();
  user.SetWindowPos(chromeWindow, 0n, 0, 0, Math.min(coverWidth - 20, 520), 500, 0x0014);
  await Bun.sleep(500);
  for (let round = 1; round <= rounds; round += 1) {
    await measured({ row: "Show the window, Space", round, button: "Show the window", input: "Space", way: "script", opens: false });
    if (round % 10 !== 0 && round !== rounds) continue;
    await chosen("Close");
    await until("The end of the dialog", 15_000, async () => ((await evaluate("front.title() === null")) === true ? true : undefined));
    await evaluate("front.addPlain()");
    for (let plain = round - ((round - 1) % 10); plain <= round; plain += 1) await measured({ row: "plain button, Space", round: plain, button: "plain", input: "Space", way: "script", opens: false });
    await evaluate("front.removePlain()");
    await chosen("Continue");
  }
  for (let round = 1; round <= Math.min(rounds, 10); round += 1) await measured({ row: "Show the window, mouse", round, button: "Show the window", input: "mouse", way: "pointer", opens: false });
  if (scenario === "show")
    for (let round = 1; round <= Math.min(rounds, 5); round += 1) {
      await measured({ row: "Show the window, Tab then Space", round, button: "Show the window", input: "Space", way: "Tab", opens: false });
      await measured({ row: "Show the window, Tab then Enter", round, button: "Show the window", input: "Enter", way: "Tab", opens: false });
    }
  await cancelled();
}
third?.kill();
say({ launchedAt, engineLines: enginesSince(launchedAt) });

const names = [...new Set(rows.flatMap(({ row }) => (typeof row === "string" ? [row] : [])))];
const table = names.map((name) => {
  const held: ReadonlyArray<Record<string, any>> = rows.filter(({ row }) => row === name);
  const count = (holds: (row: Record<string, any>) => boolean) => `${held.filter(holds).length} of ${held.length}`;
  return `| ${label} | ${name} | ${count((row) => row.clicks === 1)} | ${count((row) => row.inFront)} | ${count((row) => row.starts === 1)} | ${count((row) => row.windows?.length === 1)} | ${count((row) => row.third.everInFront)} |`;
});
for (const calls of [2, 3]) {
  const held = rows.filter((row) => row.calls === calls);
  if (held.length > 0) table.push(`| ${label} | ${calls} calls at once, all open | ${held.filter(({ opened }) => opened === calls).length} of ${held.length} | | | | |`);
}
const text = ["| Scenario | Case | One click at the button | Sign-in window in front | One start sent | One new window | Third process in front |", "| --- | --- | --- | --- | --- | --- | --- |", ...table].join("\n");
console.log(text);
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY ?? path.join(out, "summary.md"), `${text}\n`);
app.kill();
if (scenario === "after") {
  await Bun.sleep(5_000);
  say({ after: "the app is closed", folders: folders(), processes: processes().filter(({ name, line }) => name === "ownmcp-engine.exe" || (name === "chrome.exe" && !line.includes("--type="))).map(({ pid, parent, name }) => ({ pid, parent, name })) });
}
await site.dispose();
process.exit(0);
