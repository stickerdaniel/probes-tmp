import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BunServices } from "@effect/platform-bun";
import { memoryCustodian } from "@ownmcp.dev/core/redact";
import { Duration, Effect, Option } from "effect";
import { makeRunner } from "../authoring/runner.ts";
import { makeMarks } from "../authoring/recorder.ts";
import { locate } from "../locator.ts";
import { legacyLayout } from "../profile.ts";
import { generation } from "../supervisor.ts";
import { makeHand } from "./click-window-hand.ts";

const [place = "1", typist = "chrome", what = "click", clicksText = "20", aloneText = "5"] = process.argv.slice(2);
const clicks = Number(clicksText);
const aloneRounds = Number(aloneText);
const system = process.platform;
const delay = 25;
const sleep = (ms: number) => Bun.sleep(ms);
const say = (value: object) => console.log(JSON.stringify(value));
const zero = Date.now();
const guard = setTimeout(() => {
  console.log(`GUARD: ${place} ${typist} ${what} ran for 420 s`);
  process.exit(3);
}, 420_000);

const assistantPage = `<!doctype html><title>ASSISTANT</title><style>button,a,input{display:block;margin:6px;width:200px;height:30px}</style>
<button id=save>Save</button><button id=popup>Popup</button><a id=blank target=_blank href="/opened">Blank</a><input id=file type=file><button id=alert>Alert</button><button id=focus>Focus</button><input id=note>
<script>
window.taken = 0; window.hits = []; window.log = [];
addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) taken++; }, true);
addEventListener("click", (e) => hits.push({ on: e.target.id, trusted: e.isTrusted, active: navigator.userActivation.isActive, at: Date.now() }), true);
document.querySelector("#popup").onclick = () => { window.got = window.open("/opened", "_blank", "width=300,height=300") !== null; };
document.querySelector("#alert").onclick = () => alert("made up");
document.querySelector("#focus").onclick = () => window.focus();
</script>`;
const personPage = `<!doctype html><title>PERSON</title><style>html,body{margin:0;height:100%}textarea{width:100%;height:100%;box-sizing:border-box}</style><textarea id=field autofocus></textarea>
<script>window.keys = 0; addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) keys++; }, true);</script>`;
const openedPage = `<!doctype html><title>OPENED</title>opened<script>window.taken = 0; addEventListener("keydown", (e) => { if (e.isTrusted && !e.repeat) taken++; }, true);</script>`;

const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    const body = pathname === "/person" ? personPage : pathname === "/opened" ? openedPage : assistantPage;
    return new Response(body, { headers: { "content-type": "text/html" } });
  },
});
const origin = `http://127.0.0.1:${server.port}`;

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
    await asks(chrome)("Page.navigate", { url: `${origin}/` }, page.sessionId);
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
    assistant = await loaded(await attach(own, await create(own, { url: `${origin}/`, newWindow: true })), "ASSISTANT");
    await moved(own, assistant.targetId, right);
  } else if (place === "2") {
    assistant = await loaded(await attach(own, await create(own, { url: `${origin}/`, background: true })), "ASSISTANT");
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
    assistant = await attach(own, await create(own, { url: `${origin}/`, newWindow: true, background: true }));
    await ask("Emulation.setFocusEmulationEnabled", { enabled: true }, assistant.sessionId);
    await loaded(assistant, "ASSISTANT");
  }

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
  const mine = now();
  const point = await assistant.evaluate(`(() => { const box = document.querySelector("#save").getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }; })()`);
  const windowsBefore = hand.windows();
  say({
    start: true, place, typist, what, system, chrome: own.version.product, person: changes.at(-1), personSees: await person.seen(),
    assistantSees: await assistant.evaluate(`[document.visibilityState, document.hasFocus(), innerWidth, innerHeight].join()`), windows: windowsBefore, pids: { own: own.pid, everyday: everyday?.pid },
  });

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
  const round = async (name: string, act: undefined | (() => Promise<unknown>), after?: () => Promise<unknown>, least = 60) => {
    for (let tries = 0; now() !== mine && tries < 5; tries++) {
      await hand.click(person.point.x, person.point.y);
      await settle(400);
    }
    if (now() !== mine) unhealed++;
    await person.clear();
    const before = { got: await person.count(), taken: await assistant.evaluate("taken"), hits: await assistant.evaluate("hits.length") };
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
    try {
      result = await act?.();
    } catch (error) {
      result = `threw ${String(error).slice(0, 200)}`;
    }
    const receiptMs = Date.now() - t0;
    done = true;
    await typing;
    await settle(300);
    const got = (await steady(person.count)) - before.got;
    const seen = await person.seen();
    const fresh = hand.windows().filter(({ number }) => !windows.has(number));
    const others = changes.slice(mark).filter(({ id }) => id !== mine);
    const afterwards = await after?.();
    const [taken, hits] = await assistant.evaluate(`[taken - ${before.taken}, hits.slice(${before.hits})]`);
    const pressed = sent.slice(first).find(({ type }) => type === "mousePressed");
    const line = {
      round: name, typed, got, missing: typed - got, taken,
      changedMs: others[0] === undefined ? null : others[0].at - t0, changedAfterPressMs: others[0] === undefined || pressed === undefined ? null : others[0].at - pressed.at,
      to: others.map(({ label }) => label).slice(0, 3), seen, receiptMs, result, pressedAtMs: pressed === undefined ? null : pressed.at - t0, pressedMs: pressed?.ms ?? null,
      hits: hits.map(({ on, trusted, active, at }: any) => ({ on, trusted, active, afterPressMs: pressed === undefined ? at - t0 : at - pressed.at })), newWindows: fresh, ...(afterwards === undefined ? {} : { afterwards }),
    };
    say(line);
    return line;
  };

  const lines: Array<Awaited<ReturnType<typeof round>>> = [];
  const many = async (name: string, times: number, act: undefined | (() => Promise<unknown>), after?: () => Promise<unknown>) => {
    for (let index = 0; index < times; index++) lines.push(await round(name, act, after));
  };

  await many("none", 3, undefined);
  const [typedAlone, gotAlone] = [lines.reduce((all, { typed }) => all + typed, 0), lines.reduce((all, { got }) => all + got, 0)];
  if (Math.abs(typedAlone - gotAlone) > typedAlone / 20) throw new Error(`without a click ${gotAlone} of ${typedAlone} keys reach the person, so this cell measures nothing`);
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
      const seen: Array<object> = place === "4" ? [{ atTheHiddenPlace: hand.hiddenWindows(own.pid) }] : [];
      for (const { targetId, type, url, subtype } of found) {
        const where = await ask("Browser.getWindowForTarget", { targetId }).then(({ windowId, bounds }) => ({ windowId, ...bounds }), (error) => String(error.detail ?? error).slice(0, 80));
        const inside = type === "tab" ? undefined : await attach(own, targetId).then((page) => page.evaluate(`[document.visibilityState, document.hasFocus(), window.taken].join()`)).catch((error) => String(error).slice(0, 80));
        seen.push({ type, subtype, url: url.replace(origin, ""), where, inside });
      }
      for (const { targetId, type } of found) if (type !== "tab") await ask("Target.closeTarget", { targetId }).catch(() => {});
      await sleep(300);
      return seen;
    };
    await many("window.focus()", 3, clickOn("#focus"));
    await many("popup", 3, clickOn("#popup"), opened);
    await many("target=_blank", 3, clickOn("#blank"), opened);
    await ask("Page.enable", {}, assistant.sessionId);
    await many("alert", 3, async () => {
      const clicked = clickOn("#alert")();
      await sleep(2500);
      const during = { front: now() === mine, windows: hand.windows().length };
      const closed = await ask("Page.handleJavaScriptDialog", { accept: true }, assistant.sessionId).then(() => "was open", (error) => String(error.detail ?? error).slice(0, 80));
      return { outcome: await clicked, dialog: closed, during };
    });
    await many("file dialog", 1, clickOn("#file"), async () => ({ windows: hand.windows().length, atTheHiddenPlace: place === "4" ? hand.hiddenWindows(own.pid) : [] }));
  }

  const sum = (numbers: ReadonlyArray<number>) => numbers.reduce((total, one) => total + one, 0);
  const range = (numbers: ReadonlyArray<number | null>) => {
    const held = numbers.filter((one): one is number => one !== null).toSorted((a, b) => a - b);
    return held.length === 0 ? null : `${held[0]}..${held.at(-1)}, median ${held[Math.floor(held.length / 2)]}`;
  };
  for (const name of new Set(lines.map(({ round: of }) => of))) {
    const own = lines.filter(({ round: of }) => of === name);
    const hits = own.flatMap(({ hits: all }) => all);
    console.log(`SUMMARY ${JSON.stringify({
      system, place, typist, name, rounds: own.length, typed: sum(own.map(({ typed }) => typed)), taken: sum(own.map(({ taken }) => taken)), missing: sum(own.map(({ missing }) => missing)),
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
