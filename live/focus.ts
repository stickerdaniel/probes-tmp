import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const chromes = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"];
const chrome = process.env["CHROME"] ?? chromes.find((at) => existsSync(at));
if (chrome === undefined) throw new Error("no Chrome");
const launches = Number(process.env["LAUNCHES"] ?? 8);
const delays = Array.from({ length: 3 }, () => [0, 30, 100, 200, 400]).flat();
const log = { asked: 0, again: "", againAt: 0 };
const site = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname !== "/") return new Response("", { status: 204 });
    const html = { "content-type": "text/html" };
    const again = url.searchParams.get("again");
    if (again !== null) {
      log.again = again;
      log.againAt = performance.now();
      return new Response("good", { headers: html });
    }
    log.asked = performance.now();
    await Bun.sleep(Number(url.searchParams.get("d")));
    return new Response(`<script>const events = []; for (const type of ["focus", "blur", "resize"]) addEventListener(type, () => events.push(type)); const first = [history.length, outerWidth, outerHeight, innerWidth, innerHeight, screenX, screenY, devicePixelRatio, document.visibilityState, document.hasFocus()].join("_"); setTimeout(() => location.replace("/?again=" + first + "_events:" + events.join("-")), 700)</script>`, { status: 429, headers: html });
  },
});

type Message = { id?: number; method?: string; params?: any; result?: any; error?: { message: string }; sessionId?: string };
const connect = async (port: number, at: string) => {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${at}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let next = 0;
  const waiting = new Map<number, (message: Message) => void>();
  const events: Array<Message & { at: number }> = [];
  const hearers = new Set<(message: Message) => void>();
  socket.onmessage = ({ data }) => {
    const message: Message = JSON.parse(String(data));
    if (message.id !== undefined) return void (waiting.get(message.id)?.(message), waiting.delete(message.id));
    events.push({ ...message, at: performance.now() });
    for (const hear of [...hearers]) hear(message);
  };
  const call = (method: string, params: object = {}, sessionId?: string, within = 3_000) => {
    const id = ++next;
    const answer = new Promise<Message>((resolve) => waiting.set(id, resolve));
    socket.send(JSON.stringify({ id, method, params, ...(sessionId === undefined ? {} : { sessionId }) }));
    return Promise.race([answer, Bun.sleep(within).then((): Message => ({ error: { message: "no answer" } }))]).then((message) => {
      if (message.error !== undefined) problems.push(`${method}: ${message.error.message}`);
      return message.result ?? {};
    });
  };
  const until = (matches: (message: Message) => boolean, within = 3_000) => {
    const past = events.find(matches);
    if (past !== undefined) return Promise.resolve<Message | undefined>(past);
    return new Promise<Message | undefined>((resolve) => {
      const hear = (message: Message) => { if (matches(message)) { hearers.delete(hear); resolve(message); } };
      hearers.add(hear);
      setTimeout(() => { hearers.delete(hear); resolve(undefined); }, within);
    });
  };
  return { call, until, events, hearers, close: () => socket.close() };
};
type Chrome = Awaited<ReturnType<typeof connect>>;
let problems: Array<string> = [];
const page = [{ type: "page" }];
const hold = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true };
const free = { autoAttach: false, waitForDebuggerOnStart: false, flatten: true };
const made = (c: Chrome, url: string) => c.call("Target.createTarget", { url, newWindow: true, background: false }).then(({ targetId }) => String(targetId));
const own = (c: Chrome, targetId: string) => c.call("Target.attachToTarget", { targetId, flatten: true }).then(({ sessionId }) => String(sessionId));
const heldBy = (c: Chrome, targetId: string) => c.until(({ method, params }) => method === "Target.attachedToTarget" && params.targetInfo.targetId === targetId && params.waitingForDebugger).then((event) => String(event?.params.sessionId));
const blank = (first: string) => async (c: Chrome, url: string) => {
  const targetId = await made(c, first);
  const session = await own(c, targetId);
  await c.call("Log.enable", {}, session);
  await c.call("Page.navigate", { url }, session);
  return targetId;
};
const ready = (wait: (c: Chrome, session: string, targetId: string) => Promise<unknown>) => async (c: Chrome, url: string) => {
  const targetId = await made(c, "javascript:void(0)");
  const session = await own(c, targetId);
  await c.call("Log.enable", {}, session);
  await wait(c, session, targetId);
  await c.call("Page.navigate", { url }, session);
  return targetId;
};
const ways: Record<string, (c: Chrome, url: string) => Promise<string>> = {
  now: async (c, url) => {
    await c.call("Target.setAutoAttach", { ...hold, filter: page });
    const targetId = await made(c, url);
    const session = await own(c, targetId);
    await c.call("Log.enable", {}, session);
    await c.call("Target.setAutoAttach", free);
    return targetId;
  },
  together: async (c, url) => {
    await c.call("Target.setAutoAttach", { ...hold, filter: page });
    const targetId = await made(c, url);
    const session = await own(c, targetId);
    await Promise.all([c.call("Log.enable", {}, session), c.call("Target.setAutoAttach", free)]);
    return targetId;
  },
  same: async (c, url) => {
    await c.call("Target.setAutoAttach", { ...hold, filter: page });
    const targetId = await made(c, url);
    const session = await heldBy(c, targetId);
    await Promise.all([c.call("Log.enable", {}, session), c.call("Runtime.runIfWaitingForDebugger", {}, session)]);
    return targetId;
  },
  tab: async (c, url) => {
    const seen = async (message: Message) => {
      if (message.method !== "Target.attachedToTarget" || !message.params.waitingForDebugger) return;
      const session = String(message.params.sessionId);
      if (message.params.targetInfo.type === "tab") await Promise.all([c.call("Target.setAutoAttach", hold, session), c.call("Runtime.runIfWaitingForDebugger", {}, session)]);
      else await Promise.all([c.call("Log.enable", {}, session), c.call("Runtime.runIfWaitingForDebugger", {}, session)]);
    };
    c.hearers.add(seen);
    await c.call("Target.setAutoAttach", { ...hold, filter: [{ type: "tab" }] });
    const targetId = await made(c, url);
    await Bun.sleep(300);
    c.hearers.delete(seen);
    return targetId;
  },
  blank: blank("about:blank"),
  empty: blank(""),
  script: blank("javascript:void(0)"),
  direct: async (c, url) => {
    const targetId = await made(c, url);
    await own(c, targetId);
    return targetId;
  },
  sized: ready(async (c, session) => {
    for (const end = performance.now() + 5_000; performance.now() < end; ) {
      const { result } = await c.call("Runtime.evaluate", { expression: "outerWidth", returnByValue: true }, session);
      if (Number(result?.value) > 0) return;
      await Bun.sleep(20);
    }
    problems.push("no size");
  }),
  bounds: ready(async (c, _, targetId) => {
    const { bounds } = await c.call("Browser.getWindowForTarget", { targetId });
    if (!(Number(bounds?.width) > 0)) problems.push("no bounds");
  }),
  painted: ready(async (c, session) => {
    await c.call("Runtime.evaluate", { expression: "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(1))))", awaitPromise: true, returnByValue: true }, session);
  }),
  rested: ready(() => Bun.sleep(500)),
};

const only = (process.env["WAYS"] ?? "direct,script").split(",");
for (const name of only) {
  const way = ways[name];
  if (way === undefined) throw new Error(name);
  const rows: Array<{ late: number; heard: boolean; again: string; asked: number; took: number; problems: string }> = [];
  for (let launch = 0; launch < launches; launch += 1) {
    const home = mkdtempSync(path.join(process.platform === "win32" ? homedir() : tmpdir(), "ways-"));
    const running = Bun.spawn([chrome, "--remote-debugging-port=0", `--user-data-dir=${home}`, "--no-first-run", "--no-default-browser-check", "--no-startup-window", "--disable-background-networking", ...(process.platform === "linux" ? ["--no-sandbox"] : [])], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    const file = path.join(home, "DevToolsActivePort");
    for (const end = Date.now() + 30_000; !existsSync(file) && Date.now() < end; ) await Bun.sleep(50);
    await Bun.sleep(300);
    const [port, at] = readFileSync(file, "utf8").split("\n");
    for (const delay of delays) {
      const c = await connect(Number(port), at ?? "");
      problems = [];
      Object.assign(log, { asked: 0, again: "", againAt: 0 });
      await c.call("Target.setDiscoverTargets", { discover: true });
      const from = performance.now();
      const targetId = await way(c, `http://127.0.0.1:${site.port}/?d=${delay}`);
      const done = performance.now();
      for (const end = Date.now() + 4_000; log.againAt === 0 && Date.now() < end; ) await Bun.sleep(10);
      await Bun.sleep(300);
      const heard = c.events.some(({ method, params }) => method === "Log.entryAdded" && / status of 429 /.test(params.entry.text));
      rows.push({ late: delay, heard, again: log.again, asked: Math.round(log.asked - from), took: Math.round(done - from), problems: problems.join("; ") });
      console.log("ROW", name, launch, delay, JSON.stringify(rows.at(-1)));
      await c.call("Target.closeTarget", { targetId });
      c.close();
    }
    running.kill();
    await Promise.race([running.exited, Bun.sleep(5_000)]);
    try { rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
  }
  for (const delay of [0, 30, 100, 200, 400]) {
    const mine = rows.filter(({ late }) => late === delay);
    console.log(`PROOF focus ${process.platform} ${name} answer after ${delay} ms: ${mine.length} pages, outerWidth 0 in ${mine.filter(({ again }) => again.split("_")[1] === "0").length}, no focus at first in ${mine.filter(({ again }) => again.includes("_false_events")).length}, focus events in ${mine.filter(({ again }) => again.split("events:")[1]?.includes("focus")).length}, empty ${mine.filter(({ again }) => again === "").length}`);
  }
}
site.stop(true);
process.exit(0);
