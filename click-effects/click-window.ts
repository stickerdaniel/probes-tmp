import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BunServices } from "@effect/platform-bun";
import { memoryCustodian } from "@ownmcp.dev/core/redact";
import { Duration, Effect, Option, PubSub } from "effect";
import { makeRunner } from "../authoring/runner.ts";
import { makeMarks } from "../authoring/recorder.ts";
import { locate } from "../locator.ts";
import { legacyLayout } from "../profile.ts";
import { generation } from "../supervisor.ts";
import { makeHand } from "./click-window-hand.ts";

const [place = "1", typist = "chrome", asked = "click", clicksText = "20", aloneText = "5"] = process.argv.slice(2);
const [what = "click", fix] = asked.split("+");
const mailLog = process.env["PROBE_MAIL_LOG"];
const linesOf = (file: string | undefined) => (file !== undefined && existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((line) => line !== "") : []);
const clicks = Number(clicksText);
const aloneRounds = Number(aloneText);
const system = process.platform;
const delay = 25;
const sleep = (ms: number) => Bun.sleep(ms);
const say = (value: object) => console.log(JSON.stringify(value));
const zero = Date.now();
const guard = setTimeout(() => {
  console.log(`GUARD: ${place} ${typist} ${what} ran too long`);
  process.exit(3);
}, Number(process.env["PROBE_GUARD"] ?? 420_000));

const assistantPage = `<!doctype html><title>ASSISTANT</title><style>button,a,input{display:block;margin:6px;width:200px;height:30px}</style>
<button id=save>Save</button><button id=popup>Popup</button><a id=blank target=_blank href="/opened">Blank</a><input id=file type=file><button id=alert>Alert</button><button id=focus>Focus</button><a id=mail href="mailto:made-up@example.invalid">Mail</a><button id=open>Open</button><button id=save-as>Save as</button><button id=directory>Directory</button><button id=print>Print</button><input id=note>
<script>
window.taken = 0; window.hits = []; window.log = [];
addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) taken++; }, true);
addEventListener("click", (e) => hits.push({ on: e.target.id, trusted: e.isTrusted, active: navigator.userActivation.isActive, at: Date.now() }), true);
document.querySelector("#popup").onclick = () => { window.got = window.open("/opened", "_blank", "${process.env["PROBE_POPUP_SIZE"] ?? "width=800,height=700"}") !== null; };
document.querySelector("#alert").onclick = () => alert("made up");
document.querySelector("#focus").onclick = () => window.focus();
window.told = [];
for (const [id, name] of [["open", "showOpenFilePicker"], ["save-as", "showSaveFilePicker"], ["directory", "showDirectoryPicker"]]) document.querySelector("#" + id).onclick = () => window[name]().then(() => told.push("picked"), (error) => told.push(error.name));
document.querySelector("#print").onclick = () => window.print();
</script>`;
const personPage = `<!doctype html><title>PERSON</title><style>html,body{margin:0;height:100%}textarea{width:100%;height:100%;box-sizing:border-box}</style><textarea id=field autofocus></textarea>
<script>window.keys = 0; addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) keys++; }, true);</script>`;
const openedPage = `<!doctype html><title>OPENED</title>opened<br><input id=file type=file style="width:200px;height:30px"><script>window.hits = []; addEventListener("click", (e) => hits.push([e.target.id || e.target.tagName, e.isTrusted, navigator.userActivation.isActive].join()), true);window.taken = 0; addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) taken++; }, true);</script>`;

const printPage = `<!doctype html><title>PRINTS</title>prints<script>addEventListener("load", () => window.print());</script>`;

const schemes: Readonly<Record<string, string>> = { mailto: "mailto:made-up@example.invalid", tel: "tel:+15550100", own: "ownmcp-probe:made-up" };
const alonePage = (how: string, to: string, name: string) => `<!doctype html><title>ON ITS OWN</title>${how === "meta" ? `<meta http-equiv="refresh" content="0;url=${to}">` : ""}${how === "direct" ? `<a href="${to}" style="position:fixed;inset:0;display:block;font-size:40px">sign in with the program</a>` : "on its own"}${how === "iframe" ? `<iframe hidden src="${to}"></iframe>` : ""}<script>window.taken = 0; window.hits = []; window.told = []; addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) taken++; }, true);
${how === "form" ? `const form = document.createElement("form"); form.action = "${to}"; document.body.append(form); form.submit();` : ""}${how === "direct" ? `window.clicked = 0; addEventListener("click", (e) => { if (e.isTrusted) clicked++; }, true);` : ""}${how === "later" ? `window.clicked = 0; addEventListener("click", () => { clicked++; setTimeout(() => { location = "/alone?how=redirect&to=${name}"; }, 5000); });` : ""}${how === "location" ? `location = "${to}";` : how === "open" ? `told.push(window.open("${to}") === null ? "window.open gave null" : "window.open gave a window");` : ""}</script>`;

const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (request) => {
    const { pathname, searchParams } = new URL(request.url);
    const [how = "", to = ""] = [searchParams.get("how") ?? "", schemes[searchParams.get("to") ?? ""] ?? ""];
    if (pathname === "/alone" && how === "redirect") return new Response(null, { status: 302, headers: { location: to } });
    if (pathname === "/alone") return new Response(alonePage(how, to, searchParams.get("to") ?? ""), { headers: { "content-type": "text/html" } });
    const body = pathname === "/person" ? personPage : pathname === "/opened" ? openedPage : pathname === "/print" ? printPage : assistantPage;
    return new Response(body, { headers: { "content-type": "text/html" } });
  },
});
const origin = `http://127.0.0.1:${server.port}`;
const home = what === "scheme" ? "about:blank" : `${origin}/`;

const dialogs: Readonly<Record<string, readonly [string, string]>> = {
  open: ["showOpenFilePicker", "#open"], save: ["showSaveFilePicker", "#save-as"], directory: ["showDirectoryPicker", "#directory"], print: ["window.print()", "#print"], printload: ["window.print() at load, no click", ""],
};

const shoot = async (pid: number, wanted: string) => {
  const file = wanted.replace("%", String(Date.now()));
  try {
    if (system === "darwin") await Bun.spawn(["screencapture", "-x", file]).exited;
    else if (system === "win32") await Bun.spawn(["powershell", "-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $r = [System.Windows.Forms.SystemInformation]::VirtualScreen; $b = New-Object System.Drawing.Bitmap $r.Width, $r.Height; [System.Drawing.Graphics]::FromImage($b).CopyFromScreen($r.Location, [System.Drawing.Point]::Empty, $r.Size); $b.Save('${file}')`]).exited;
    else {
      const env = Object.fromEntries(readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").map((one) => [one.slice(0, one.indexOf("=")), one.slice(one.indexOf("=") + 1)]).filter(([name]) => name === "DISPLAY" || name === "XAUTHORITY"));
      await Bun.spawn(["import", "-window", "root", file], { env: { ...process.env, ...env } }).exited;
    }
    console.log(`PICTURE ${file} ${existsSync(file) ? "taken" : "missing"}`);
  } catch (error) {
    console.log(`PICTURE ${file} missing: ${error}`);
  }
};
const refuse = async (chrome: any, now = false, stay = 1500) => {
  const call = (method: string, params: object = {}, session?: string): Promise<any> => Effect.runPromise(chrome.call(method, params, session, Duration.millis(5000)));
  let targetId = "";
  for (let tries = 0; targetId === ""; tries++) {
    try {
      targetId = (await call("Target.createTarget", { url: "about:blank", background: true, ...(system === "darwin" || place === "1" ? { hidden: true } : {}) })).targetId;
    } catch (error) {
      if (tries > 200) throw error;
      await sleep(25);
    }
  }
  const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
  await sleep(300);
  await call("Runtime.evaluate", { expression: `location.href = "ownmcp-no-program:"; 1`, userGesture: false }, sessionId);
  let answers = "its page was closed at once";
  if (!now) {
    await sleep(stay);
    answers = await call("Runtime.evaluate", { expression: "1 + 1", returnByValue: true }, sessionId).then(({ result }) => `its page answers ${result.value}`, () => "its page does not answer");
    if (process.env["PROBE_SHOT"] !== undefined) await shoot(chrome.pid, process.env["PROBE_SHOT"]);
  }
  await call("Target.closeTarget", { targetId });
  return answers;
};

type Page = { targetId: string; sessionId: string; evaluate: (expression: string) => Promise<any> };

const main = async (own: any, everyday: any) => {
  const asks = (chrome: any) => (method: string, params: object = {}, session?: string, within = 15_000): Promise<any> => Effect.runPromise(chrome.call(method, params, session, Duration.millis(within)));
  const ask = asks(own);

  const attach = async (chrome: any, targetId: string): Promise<Page> => {
    const call = asks(chrome);
    const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
    const evaluate = async (expression: string) => {
      const answer = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (answer.exceptionDetails) throw new Error(JSON.stringify(answer.exceptionDetails).slice(0, 300));
      return answer.result.value;
    };
    return { targetId, sessionId, evaluate };
  };
  const loaded = async (page: Page, title: string) => {
    for (let tries = 0; tries < 200; tries++) {
      if (what === "scheme" && title === "ASSISTANT") await page.evaluate(`document.title = "ASSISTANT"; window.taken = 0; window.hits = []; window.told = []; document.body.innerHTML = "<button id=save>Save</button>"; 1`).catch(() => {});
      if (await page.evaluate(`document.readyState === "complete" && document.title === "${title}"`).catch(() => false)) return page;
      await sleep(100);
    }
    throw new Error(`the page ${title} did not load`);
  };
  const create = async (chrome: any, params: object) => {
    for (let tries = 0; ; tries++) {
      try {
        return (await asks(chrome)("Target.createTarget", params)).targetId as string;
      } catch (error) {
        if (tries > 200) throw error;
        await sleep(25);
      }
    }
  };
  const size = Number(process.env["PROBE_WIDTH"] ?? 1024);
  const height = 560;
  const half = Math.floor(size / 2);
  const left = { left: 0, top: 30, width: half, height };
  const right = { left: half, top: 30, width: size - half, height };
  const moved = async (chrome: any, targetId: string, bounds: object) => {
    const { windowId } = await asks(chrome)("Browser.getWindowForTarget", { targetId });
    await asks(chrome)("Browser.setWindowBounds", { windowId, bounds });
  };

  const hidden = async (chrome: any) => {
    const page = await attach(chrome, await create(chrome, { url: "about:blank", background: true, hidden: true }));
    await asks(chrome)("Emulation.setFocusEmulationEnabled", { enabled: true }, page.sessionId);
    const [width, tall] = await page.evaluate("[screen.width, screen.height]");
    const wanted = width > 0 && tall > 0 ? { width, height: tall } : { width: 1280, height: 720 };
    await asks(chrome)("Emulation.setVisibleSize", wanted, page.sessionId).catch(() => asks(chrome)("Emulation.setDeviceMetricsOverride", { ...wanted, deviceScaleFactor: 0, mobile: false }, page.sessionId));
    await asks(chrome)("Page.navigate", { url: home }, page.sessionId);
    return loaded(page, "ASSISTANT");
  };

  const hand = await makeHand(path.join(data, "hand"));
  let person: { count: () => Promise<number>; clear: () => Promise<void>; seen: () => Promise<string>; point: { x: number; y: number }; page?: Page };
  let assistant: Page;
  const personChrome = place === "4" ? everyday : own;

  const personTab = async (bounds: object) => {
    const page = await loaded(await attach(personChrome, await create(personChrome, { url: `${origin}/person`, newWindow: true })), "PERSON");
    await moved(personChrome, page.targetId, bounds);
    return page;
  };
  const front = typist === "chrome" ? await personTab(left) : place === "2" || place === "3" ? await personTab(right) : undefined;

  if (place === "1") {
    assistant = await loaded(await attach(own, await create(own, { url: home, newWindow: true })), "ASSISTANT");
    await moved(own, assistant.targetId, right);
  } else if (place === "2") {
    assistant = await loaded(await attach(own, await create(own, { url: home, background: true })), "ASSISTANT");
  } else if (place === "3") {
    assistant = await hidden(own);
  } else if (system === "darwin") {
    const stub = path.join(data, "stub");
    mkdirSync(stub, { recursive: true });
    writeFileSync(path.join(stub, "manifest.json"), JSON.stringify({ manifest_version: 3, name: "OwnMCP", version: "1", background: { service_worker: "worker.js" } }));
    writeFileSync(path.join(stub, "worker.js"), "");
    await ask("Extensions.loadUnpacked", { path: stub }).catch((error) => say({ extension: String(error) }));
    assistant = await hidden(own);
  } else {
    assistant = await attach(own, await create(own, { url: home, newWindow: true, background: true }));
    await ask("Emulation.setFocusEmulationEnabled", { enabled: true }, assistant.sessionId);
    await loaded(assistant, "ASSISTANT");
  }

  if (personChrome !== undefined) await hand.raise(personChrome.pid).catch((error) => say({ raise: String(error) }));
  if (typist === "chrome") {
    const page = front!;
    person = {
      page,
      count: () => page.evaluate("keys"),
      clear: () => page.evaluate(`document.querySelector("#field").value = ""; 1`),
      seen: () => page.evaluate(`[document.visibilityState, document.hasFocus(), document.activeElement?.id].join()`),
      point: { x: left.left + Math.floor(left.width / 2), y: left.top + 350 },
    };
  } else {
    const app = await hand.app({ x: 10, y: 40, width: half - 40, height: 400 });
    person = { count: async () => app.count(), clear: async () => {}, seen: async () => "", point: { x: 10 + Math.floor((half - 40) / 2), y: 40 + 250 } };
  }

  const changes: Array<{ at: number; id: string; label: string }> = [];
  const watcher = hand.watch((change) => changes.push(change));
  const now = () => changes.at(-1)?.id ?? "";
  const settle = async (ms: number) => {
    for (let last = changes.length, since = Date.now(); Date.now() - since < ms; await sleep(20)) if (changes.length !== last) [last, since] = [changes.length, Date.now()];
  };
  await sleep(1500);
  await hand.click(person.point.x, person.point.y);
  await settle(800);
  for (let tries = 0; tries < 5; tries++) {
    const inFront = typist === "chrome" ? (await person.seen()) === "visible,true,field" : /OTHER PROGRAM|app=hand/.test(changes.at(-1)?.label ?? "");
    if (inFront) break;
    say({ notInFront: changes.at(-1), sees: await person.seen() });
    if (personChrome !== undefined) await hand.raise(personChrome.pid).catch(() => {});
    await hand.click(person.point.x, person.point.y);
    await settle(800);
  }
  const mine = now();
  const hiddenWindows = (): ReadonlyArray<string> => {
    try {
      return hand.hiddenWindows(own.pid);
    } catch (error) {
      return [`not listed: ${String(error).slice(0, 120)}`];
    }
  };
  const point = await assistant.evaluate(`(() => { const box = document.querySelector("#save").getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }; })()`);
  const windowsBefore = hand.windows();
  say({
    start: true, place, typist, what, system, chrome: own.version.product, person: changes.at(-1), personSees: await person.seen(),
    assistantSees: await assistant.evaluate(`[document.visibilityState, document.hasFocus(), innerWidth, innerHeight].join()`), windows: windowsBefore, pids: { own: own.pid, everyday: everyday?.pid },
  });

  if (system === "linux") {
    const environment = (pid: number | "self") => Object.fromEntries(readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").map((one) => [one.slice(0, one.indexOf("=")), one.slice(one.indexOf("=") + 1)]));
    const [chromes, persons] = [environment(own.pid), process.env];
    say({ pathOfChrome: chromes["PATH"], pathOfThePerson: persons["PATH"] });
    say({ environment: Object.fromEntries(["DISPLAY", "XAUTHORITY", "DBUS_SESSION_BUS_ADDRESS", "WAYLAND_DISPLAY", "XDG_CURRENT_DESKTOP", "XDG_RUNTIME_DIR"].map((name) => [name, chromes[name] === undefined ? "absent" : chromes[name] === persons[name] ? "as in the person's session" : "of its own"])) });
  }

  const sent: Array<{ method: string; type?: string; at: number; ms?: number }> = [];
  const heard = {
    ...own,
    call: (method: string, params: any, session: any, within: any) =>
      Effect.suspend(() => {
        const entry: (typeof sent)[number] = { method, type: params?.type, at: Date.now() };
        if (method.startsWith("Input.")) sent.push(entry);
        return Effect.ensuring(own.call(method, params, session, within) as Effect.Effect<unknown>, Effect.sync(() => (entry.ms = Date.now() - entry.at)));
      }),
  };
  const chain: any = {
    lookup: () => Effect.succeed({ _tag: "Free" }),
    captureEnded: () => Effect.void,
    dispatch: (action: any, { capture, send }: any) =>
      Effect.map(send(Number.POSITIVE_INFINITY), (settled: any) => ({
        _tag: "Won",
        receipt: {
          id: crypto.randomUUID(), after: action.after, capture: { id: capture, disposition: "complete" },
          attempt: settled.outcome === "committed" ? { state: "committed", receipt: "r", value: settled.value, continuation: null } : settled.outcome === "rejected" ? { state: "rejected", retry: settled.retry ?? "never" } : { state: "unknown" },
        },
      })),
  };
  const runner = makeRunner({
    chain, session: "s", tab: { generation: heard, current: Effect.succeed(Option.some(own)), target: assistant.targetId, origin } as any, offered: new Set(["navigate", "click", "type", "press"]) as any,
    toolOf: (action) => action, invalidates: () => [], allows: () => Effect.succeed(true), standing: Effect.succeed("signedIn"),
    open: () => Effect.succeed({ id: "c", action: () => Effect.void, request: () => Effect.void, observed: () => Effect.void, outcome: () => Effect.void, stopped: Effect.never, end: Effect.void } as any),
    required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), isSessionOpen: () => Effect.succeed(true), cools: () => Effect.void,
  });
  const clickOn = (selector: string) => () =>
    Effect.runPromise(Effect.match(runner({ action: "click", target: { selector }, after: "before" } as any), { onFailure: (failure) => `refused ${failure.cause._tag} ${failure.dispatch}`, onSuccess: (receipt) => receipt.outcome }));

  const steady = async (read: () => Promise<number>) => {
    let [value, same] = [await read(), 0];
    for (let tries = 0; tries < 60 && same < 3; tries++) {
      await sleep(50);
      const next = await read();
      same = next === value ? same + 1 : 0;
      value = next;
    }
    return value;
  };

  let unhealed = 0;
  const watched = async <A>(act: () => Promise<A>, since: () => number) => {
    const all = () => [...hand.windows().map((one) => ({ ...one, where: "person's desktop" })), ...hand.everything(own.pid)] as Array<{ number: number; owner: number; title?: string; width?: number; height?: number; minimized?: boolean; program?: string; where?: string }>;
    const [known, seen] = [new Set(all().map(({ number }) => number)), new Map<number, string>()];
    const place4 = new Set(hiddenWindows());
    const hiddens = new Set<string>();
    let over = false;
    const looking = (async () => {
      while (!over) {
        for (const { number, title, width, height, minimized, program, where } of all()) if (!known.has(number) && !seen.has(number)) seen.set(number, `${program === undefined ? "" : `${program} `}${title ?? "?"} ${width}x${height}${minimized ? " minimized" : ""} (${where}) after ${Date.now() - since()} ms`);
        for (const title of hiddenWindows()) if (!place4.has(title)) hiddens.add(title);
        await sleep(300);
      }
    })();
    try {
      return { result: await act(), seen, hiddens };
    } finally {
      over = true;
      await looking;
    }
  };
  const round = async (name: string, act: undefined | (() => Promise<unknown>), after?: () => Promise<unknown>, least = 60) => {
    for (let tries = 0; now() !== mine && tries < 5; tries++) {
      await hand.click(person.point.x, person.point.y);
      await settle(400);
    }
    if (now() !== mine) unhealed++;
    await person.clear();
    const before = { got: await person.count(), taken: await assistant.evaluate("taken"), hits: await assistant.evaluate("hits.length") };
    const hiddenBefore = place === "4" ? hiddenWindows() : [];
    const windows = new Set(hand.windows().map(({ number }) => number));
    let [typed, done] = [0, false];
    const typing = (async () => {
      while ((!done || typed < least) && typed < 600) {
        await hand.type(20, delay);
        typed += 20;
      }
    })();
    for (const since = Date.now(); (await person.count()) - before.got < 3 && Date.now() - since < 5000; await sleep(10));
    const [t0, mark, first] = [Date.now(), changes.length, sent.length];
    let result: unknown;
    const keysBefore = (await person.count()) - before.got;
    const proven = now() === mine && keysBefore >= 3 && (typist !== "chrome" || (await person.seen()) === "visible,true,field");
    try {
      result = proven ? await act?.() : "invalid: the person's window was not proven in front";
    } catch (error) {
      result = `threw ${String(error).slice(0, 200)}`;
    }
    const receiptMs = Date.now() - t0;
    let during: object | undefined;
    if (!["click", "alone", "raw", "effects"].includes(what)) {
      for (const since = Date.now(); Date.now() - since < (what === "noclick" ? 5000 : 2500); await sleep(100)) {
        const [persons, hiddens] = [hand.windows().filter(({ number }) => !windows.has(number)).map(({ title, owner }) => `${title} pid=${owner}`), hiddenWindows().filter((title) => !hiddenBefore.includes(title))];
        during = { atMs: Date.now() - t0, person: persons, hidden: hiddens };
        if (persons.length + hiddens.length > 0) break;
      }
    }
    done = true;
    await typing;
    await settle(300);
    const got = (await steady(person.count)) - before.got;
    const seen = await person.seen();
    const fresh = hand.windows().filter(({ number }) => !windows.has(number));
    const others = changes.slice(mark).filter(({ id }) => id !== mine);
    const afterwards = await after?.();
    const answer = await Promise.race([assistant.evaluate(`[(window.taken ?? 0) - ${before.taken}, window.hits?.slice(${before.hits}) ?? [], window.told ?? []]`).catch(() => undefined), sleep(3000).then(() => undefined)]);
    const [taken, hits, told] = answer ?? [0, [], ["the page does not answer"]];
    const pressed = sent.slice(first).find(({ type }) => type === "mousePressed");
    const line = {
      round: name, proven, keysBefore, typed, got, missing: typed - got, taken,
      changedMs: others[0] === undefined ? null : others[0].at - t0, changedAfterPressMs: others[0] === undefined || pressed === undefined ? null : others[0].at - pressed.at,
      to: others.map(({ label }) => label).slice(0, 3), seen, receiptMs, result, pressedAtMs: pressed === undefined ? null : pressed.at - t0, pressedMs: pressed?.ms ?? null,
      activeAtEnd: changes.at(-1)?.label, hiddenNew: place === "4" ? hiddenWindows().filter((title) => !hiddenBefore.includes(title)) : [], ...(during === undefined ? {} : { during }), hits: hits.map(({ on, trusted, active, at }: any) => ({ on, trusted, active, afterPressMs: pressed === undefined ? at - t0 : at - pressed.at })), newWindows: fresh, told, ...(afterwards === undefined ? {} : { afterwards }),
    };
    say(line);
    return line;
  };

  const lines: Array<Awaited<ReturnType<typeof round>>> = [];
  const many = async (name: string, times: number, act: undefined | (() => Promise<unknown>), after?: () => Promise<unknown>, least = 60) => {
    for (let index = 0; index < times; index++) lines.push(await round(name, act, after, least));
  };

  await many("none", ["click", "alone", "raw", "effects", "mail"].includes(what) ? 3 : 1, undefined);
  const [typedAlone, gotAlone] = [lines.reduce((all, { typed }) => all + typed, 0), lines.reduce((all, { got }) => all + got, 0)];
  if (gotAlone === 0 || Math.abs(typedAlone - gotAlone) > typedAlone / 20) throw new Error(`without a click ${gotAlone} of ${typedAlone} keys reach the person, so this cell measures nothing`);
  if (what === "click") {
    await many("click", clicks, clickOn("#save"));
  } else if (what === "alone" || what === "raw") {
    const input = (type: string, extra: object = {}) => () => ask("Input.dispatchMouseEvent", { type, ...point, button: type === "mouseMoved" ? "none" : "left", ...(type === "mouseMoved" ? {} : { clickCount: 1 }), ...extra }, assistant.sessionId).then(() => "answered");
    if (what === "raw") await many("raw click", clicks, () => input("mousePressed", { buttons: 1 })().then(input("mouseReleased", { buttons: 0 })));
    const alone = what === "raw" ? async () => {} : many;
    await alone("DOM.focus", aloneRounds, async () => {
      const { result } = await ask("Runtime.evaluate", { expression: `document.querySelector("#note")` }, assistant.sessionId);
      await ask("DOM.focus", { objectId: result.objectId }, assistant.sessionId);
      return "answered";
    });
    await alone("mouseMoved", aloneRounds, input("mouseMoved"));
    await alone("mousePressed", aloneRounds, input("mousePressed", { buttons: 1 }), input("mouseReleased", { buttons: 0 }));
    await alone("mouseReleased", aloneRounds, input("mouseReleased", { buttons: 0 }));
    await alone("Target.activateTarget", aloneRounds, () => ask("Target.activateTarget", { targetId: assistant.targetId }).then(() => "answered"));
    if (place === "1") await alone("hand on the assistant's window", aloneRounds, () => hand.click(right.left + Math.floor(right.width / 2), right.top + 450));
  } else {
    const targets = async () => (await ask("Target.getTargets", { filter: [{}] })).targetInfos.filter(({ type }: any) => type === "page" || type === "other" || type === "tab") as Array<{ targetId: string; type: string; subtype?: string; url: string; title: string }>;
    const known = new Set((await targets()).map(({ targetId }) => targetId));
    const opened = async () => {
      const found = (await targets()).filter(({ targetId }) => !known.has(targetId));
      const seen: Array<object> = place === "4" ? [{ atTheHiddenPlace: hiddenWindows() }] : [];
      for (const { targetId, type, url, subtype } of found) {
        const where = await ask("Browser.getWindowForTarget", { targetId }).then(({ windowId, bounds }) => ({ windowId, ...bounds }), (error) => String(error.detail ?? error).slice(0, 80));
        const inside = type === "tab" ? undefined : await attach(own, targetId).then((page) => page.evaluate(`[document.visibilityState, document.hasFocus(), window.taken].join()`)).catch((error) => String(error).slice(0, 80));
        seen.push({ type, subtype, url: url.replace(origin, ""), where, inside });
      }
      for (const { targetId, type } of found) if (type !== "tab") await ask("Target.closeTarget", { targetId }).catch(() => {});
      await sleep(300);
      return seen;
    };
    const effect = (selector: string) => async () => {
      const result = await clickOn(selector)();
      if (result !== "notSent" && !result.startsWith("refused")) return result;
      const { x, y } = await assistant.evaluate(`(() => { const box = document.querySelector("${selector}").getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }; })()`);
      for (const [type, buttons] of [["mousePressed", 1], ["mouseReleased", 0]] as const) void ask("Input.dispatchMouseEvent", { type, buttons, x, y, button: "left", clickCount: 1 }, assistant.sessionId).catch(() => {});
      await sleep(1000);
      return `${result}, then pressed raw`;
    };
    if (what === "popupfile" || what === "blankfile") {
      if (fix === "intercept") {
        await ask("Page.enable", {}, assistant.sessionId);
        await ask("Page.setInterceptFileChooserDialog", { enabled: true }, assistant.sessionId);
      }
      let opened: Page | undefined;
      await many(what === "blankfile" ? "file dialog in a page from target=_blank" : "file dialog in a popup", 1, async () => {
        const first = await effect(what === "blankfile" ? "#blank" : "#popup")();
        for (let tries = 0; opened === undefined && tries < 40; tries++) {
          const target = (await targets()).find(({ targetId, type, url }) => type === "page" && url.endsWith("/opened") && !known.has(targetId));
          if (target !== undefined) opened = await attach(own, target.targetId);
          else await sleep(100);
        }
        if (opened === undefined) return `${first}, no popup`;
        await loaded(opened, "OPENED");
        await ask("Emulation.setFocusEmulationEnabled", { enabled: true }, opened.sessionId);
        await sleep(Number(process.env["PROBE_POPUP_WAIT"] ?? 1000));
        const { x, y } = await opened.evaluate(`(() => { const box = document.querySelector("#file").getBoundingClientRect(); return { x: Math.round(box.x + 40), y: Math.round(box.y + box.height / 2) }; })()`);
        for (const [type, buttons] of [["mousePressed", 1], ["mouseReleased", 0]] as const) await ask("Input.dispatchMouseEvent", { type, buttons, x, y, button: "left", clickCount: 1 }, opened.sessionId);
        await sleep(4000);
        return `${first}, then pressed raw at ${x},${y} in the popup`;
      }, async () => ({ popupHits: await opened?.evaluate("[...hits, document.visibilityState, document.hasFocus(), innerWidth, innerHeight].join(' ')"), person: hand.windows().map(({ title, owner }) => `${title} pid=${owner}`), hidden: hiddenWindows() }), 200);
    } else if (what === "file") {
      if (fix === "intercept") {
        await ask("Page.enable", {}, assistant.sessionId);
        await ask("Page.setInterceptFileChooserDialog", { enabled: true }, assistant.sessionId);
      }
      await many("file dialog", fix === "intercept" ? clicks : 1, effect("#file"), async () => ({ person: hand.windows().map(({ title, owner }) => `${title} pid=${owner}`), hidden: hiddenWindows() }), 200);
    } else if (what in dialogs) {
      if (fix === "intercept") {
        await ask("Page.enable", {}, assistant.sessionId);
        await ask("Page.setInterceptFileChooserDialog", { enabled: true }, assistant.sessionId);
      }
      const [name = "", selector = ""] = dialogs[what] ?? [];
      const navigates = () => ask("Page.navigate", { url: `${origin}/print` }, assistant.sessionId, 3000).then(() => "navigated", () => "the navigation did not answer");
      await many(name, 1, selector === "" ? navigates : effect(selector), async () => ({ person: hand.windows().map(({ title, owner }) => `${title} pid=${owner}`), hidden: hiddenWindows(), targets: (await targets()).filter(({ targetId }) => !known.has(targetId)).map(({ type, url }) => `${type} ${url.replace(origin, "")}`) }), 200);
    } else if (what === "scheme") {
      let [asked, sights, hiddens]: [number, ReadonlyArray<string>, ReadonlyArray<string>] = [Date.now(), [], []];
      const line = await round("ownmcp-no-program: alone", async () => {
        asked = Date.now();
        const { result, seen, hiddens: found } = await watched(async () => {
          const answers = await refuse(own, fix === "now", 8000);
          await sleep(fix === "now" ? 8000 : 3000);
          return answers;
        }, () => asked);
        [sights, hiddens] = [[...seen.values()], [...found]];
        return result;
      }, undefined, 500);
      lines.push(line);
      console.log(`CASE ${system} place=${place} ownmcp-no-program: alone, page ${fix === "now" ? "closed at once" : "left open for 8 s"}: ${line.proven ? "" : "INVALID "}window changed ${line.to.length > 0 ? `yes, to ${line.to.join(", ")}` : "no"}, keys gone ${line.missing} of ${line.typed}, new windows ${sights.join("; ") || "none"}, new at the hidden place ${hiddens.join("; ") || "none"}, ${line.result}`);
    } else if (what === "noclick") {
      const [how = "", to = "", ...flags] = (fix ?? "").split("-");
      const has = (flag: string) => flags.includes(flag);
      const openedBy = has("target") ? "Target.createTarget" : has("link") ? "Page.navigate link" : has("auto") ? "Page.navigate auto_toplevel" : "Page.navigate";
      const address = (time: number) => `${origin}/alone?how=${how}&to=${to}&time=${time}`;
      let made: string | undefined;
      const said: Array<string> = [];
      Effect.runFork(
        Effect.scoped(
          Effect.gen(function* () {
            const events = yield* own.events as Effect.Effect<any>;
            for (;;) {
              const { method, params } = (yield* PubSub.take(events)) as any;
              if (method === "Log.entryAdded") said.push(`${params.entry.level}: ${params.entry.text}`);
              if (method === "Runtime.consoleAPICalled") said.push(`${params.type}: ${params.args.map((one: any) => one.value ?? one.description).join(" ")}`);
            }
          }),
        ) as Effect.Effect<never>,
      );
      let [clickedAt, sights]: [number, ReadonlyArray<string>] = [Date.now(), []];
      const go = async (time: number) => {
        if (has("target")) {
          made = (await ask("Target.createTarget", { url: address(time), newWindow: true, ...(place === "1" ? {} : { background: true }) })).targetId as string;
          if (place === "1") await moved(own, made, right).catch(() => {});
        } else await ask("Page.navigate", { url: address(time), ...(has("link") ? { transitionType: "link" } : has("auto") ? { transitionType: "auto_toplevel" } : {}) }, assistant.sessionId, 5000);
        if (how !== "later" && how !== "direct") return "opened";
        if (how === "direct" && made !== undefined) {
          const { sessionId } = await attach(own, made);
          for (const domain of ["Log.enable", "Runtime.enable"]) await ask(domain, {}, sessionId);
        }
        await sleep(1500);
        const { result: clicked, seen } = await watched(async () => {
          clickedAt = Date.now();
          await hand.click(right.left + Math.floor(right.width / 2), right.top + 400);
          const page = made === undefined ? assistant : await attach(own, made);
          const count = await page.evaluate("window.clicked ?? 0");
          await sleep(how === "direct" ? 8000 : 12000);
          return count;
        }, () => clickedAt);
        sights = [...seen.values()];
        return `opened, the person clicked ${clicked} time in it`;
      };
      if (has("refuse")) {
        const asking = await round("the request to a scheme of no program", () => refuse(own, has("now")), async () => ({ handler: linesOf(mailLog).length, hidden: hiddenWindows(), targets: (await targets()).filter(({ targetId }) => !known.has(targetId)).map(({ type, url }) => `${type} ${url.replace(origin, "")}`) }), 200);
        lines.push(asking);
        console.log(`CASE ${system} place=${place} the used-up request itself: ${asking.proven ? "" : "INVALID "}window changed ${asking.to.length > 0 ? `yes, to ${asking.to.join(", ")}` : "no"}, keys gone ${asking.missing} of ${asking.typed}, new windows ${asking.newWindows.length}, ${asking.result}`);
      }
      for (let index = 0; index < (has("twice") || has("click") ? 2 : 1); index++) {
        if (index === 1 && has("click")) for (const [type, buttons] of [["mousePressed", 1], ["mouseReleased", 0]] as const) await ask("Input.dispatchMouseEvent", { type, buttons, ...point, button: "left", clickCount: 1 }, assistant.sessionId);
        const [told, keys] = [linesOf(mailLog).length, linesOf(`${mailLog}.keys`).length];
        let started: ReadonlyArray<string> = [];
        const line = await round(`on its own, load ${index + 1}`, () => go(index), async () => {
          started = linesOf(mailLog).slice(told);
          const seen = { handler: started, handlerKeys: linesOf(`${mailLog}.keys`).length - keys, hidden: hiddenWindows(), targets: (await targets()).filter(({ targetId }) => !known.has(targetId)).map(({ type, url }) => `${type} ${url.replace(origin, "")}`) };
          await sleep(started.length > 0 ? 6500 : 300);
          if (process.env["PROBE_SHOT_AFTER"] !== undefined) await shoot(own.pid, process.env["PROBE_SHOT_AFTER"]);
          if (made !== undefined) await ask("Target.closeTarget", { targetId: made }).catch(() => {});
          return seen;
        }, 280);
        lines.push(line);
        const gesture = typist === "chrome" && place !== "4" ? ", the person types in a window of the same Chrome" : index === 1 && has("click") ? ", after a CDP click" : "";
        console.log(`CASE ${system} place=${place} ${how} ${to === "own" ? `ownmcp-probe (${has("ask") ? "no permission in the profile" : "allowed in the profile"})` : to} by ${openedBy}, request ${has("refuse") ? "used up" : "not used up"}${has("restart") ? " and once before a restart of Chrome" : ""}${gesture}, load ${index + 1}: ${line.proven ? "" : "INVALID "}program ${started.length > 0 ? `STARTED (${started.join("; ")})` : "not started"}, window changed ${line.to.length > 0 ? `yes, to ${line.to.join(", ")}` : "no"}, keys gone ${line.missing} of ${line.typed}, keys in the program ${(line as any).afterwards?.handlerKeys ?? 0}, new windows on the person's display: ${line.newWindows.map(({ title, width, height, minimized, program }) => `${program === undefined ? "" : `${program} `}${title ?? "?"} ${width}x${height}${minimized ? " minimized" : ""}`).join("; ") || "none"}${how === "direct" ? `, console: ${said.filter((one) => !/favicon/.test(one)).map((one) => JSON.stringify(one.slice(0, 220))).join(" ") || "nothing"}` : ""}${how === "later" || how === "direct" ? `, seen after the click: ${sights.join("; ") || "none"}` : ""}, ${line.result}`);
      }
    } else if (what === "mail") {
      for (let index = 0; index < 3; index++) {
        const [told, keys] = [linesOf(mailLog).length, linesOf(`${mailLog}.keys`).length];
        await many("mailto:", 1, effect("#mail"), async () => {
          const seen = { handler: linesOf(mailLog).slice(told), handlerKeys: linesOf(`${mailLog}.keys`).length - keys };
          await sleep(7000);
          return seen;
        }, 160);
      }
    } else {
    await many("window.focus()", 3, effect("#focus"));
    await many("popup", 3, effect("#popup"), opened);
    await many("target=_blank", 3, effect("#blank"), opened);
    await ask("Page.enable", {}, assistant.sessionId);
    await many("alert", 3, async () => {
      const clicked = effect("#alert")();
      await sleep(2500);
      const during = { front: now() === mine, windows: hand.windows().length };
      const closed = await ask("Page.handleJavaScriptDialog", { accept: true }, assistant.sessionId).then(() => "was open", (error) => String(error.detail ?? error).slice(0, 80));
      return { outcome: await clicked, dialog: closed, during };
    });
    }
  }

  const sum = (numbers: ReadonlyArray<number>) => numbers.reduce((total, one) => total + one, 0);
  const range = (numbers: ReadonlyArray<number | null>) => {
    const held = numbers.filter((one): one is number => one !== null).toSorted((a, b) => a - b);
    return held.length === 0 ? null : `${held[0]}..${held.at(-1)}, median ${held[Math.floor(held.length / 2)]}`;
  };
  for (const name of new Set(lines.map(({ round: of }) => of))) {
    const every = lines.filter(({ round: of }) => of === name);
    const own = every.filter(({ proven }) => proven);
    const hits = own.flatMap(({ hits: all }) => all);
    console.log(`SUMMARY ${JSON.stringify({
      system, place, typist, name: fix === undefined ? name : `${name} (${fix})`, rounds: own.length, invalid: every.length - own.length, typed: sum(own.map(({ typed }) => typed)), taken: sum(own.map(({ taken }) => taken)), missing: sum(own.map(({ missing }) => missing)),
      windowChanged: own.filter(({ changedMs }) => changedMs !== null).length, changedMs: range(own.map(({ changedMs }) => changedMs)), changedAfterPressMs: range(own.map(({ changedAfterPressMs }) => changedAfterPressMs)),
      hits: hits.length, trusted: hits.filter(({ trusted }) => trusted).length, activation: hits.filter(({ active }) => active).length, receiptMs: range(own.map(({ receiptMs }) => receiptMs)), clickAfterPressMs: range(hits.map(({ afterPressMs }: any) => afterPressMs)),
      results: [...new Set(own.map(({ result }) => (typeof result === "string" ? result : JSON.stringify(result))))].slice(0, 4), newWindows: sum(own.map(({ newWindows }) => newWindows.length)),
    })}`);
  }
  console.log(`DONE ${place} ${typist} ${what} unhealed ${unhealed} after ${Date.now() - zero} ms`);
  watcher.stop();
  hand.stop();
};

const data = mkdtempSync(path.join(system === "win32" ? tmpdir() : "/tmp", "ownmcp-click-"));
let code = 0;
try {
  await Effect.runPromise(
    Effect.gen(function* () {
      const { executable } = yield* locate;
      const start = (name: string, where: "userDesktop" | "ownDesktop", keepsSignIn: boolean) => generation({ executable, layout: legacyLayout(path.join(data, name)), admission: Effect.void, place: where, keepsSignIn });
      const everyday = place === "4" && typist === "chrome" ? yield* start("everyday", "userDesktop", false) : undefined;
      if (what === "noclick" && (fix ?? "").split("-")[1] === "own" && !(fix ?? "").split("-").includes("ask")) {
        const profile = path.join(legacyLayout(path.join(data, "own")).profile, "Default");
        mkdirSync(profile, { recursive: true });
        writeFileSync(path.join(profile, "Preferences"), JSON.stringify({ protocol_handler: { allowed_origin_protocol_pairs: { [origin]: { "ownmcp-probe": true } } } }));
      }
      if (asked.split("-").includes("restart")) yield* Effect.scoped(Effect.flatMap(start("own", place === "4" && system !== "darwin" ? "ownDesktop" : "userDesktop", place === "4"), (before) => Effect.promise(() => refuse(before))));
      const own = yield* start("own", place === "4" && system !== "darwin" ? "ownDesktop" : "userDesktop", place === "4");
      yield* Effect.promise(() => main(own, everyday));
    }).pipe(Effect.scoped, Effect.provide(BunServices.layer)) as Effect.Effect<void>,
  );
} catch (error) {
  console.log(`FAILED ${place} ${typist} ${what}: ${error instanceof Error ? error.stack : JSON.stringify(error)}`);
  code = 1;
}
server.stop(true);
clearTimeout(guard);
rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
process.exit(code);
