import { afterEach, test } from "bun:test";
import path from "node:path";
import { Effect, Layer, Logger, ManagedRuntime } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { holdersOf, processTable } from "../../../packages/browser/processes.ts";
import { accountLayout } from "../../../packages/browser/profile.ts";
import { alive } from "../../../packages/browser/test/support.ts";
import { chromeBrowser, connectEngineAt } from "./connect-engine.ts";
import { closeByPerson, evaluateIn, settles, signedInAs } from "./fixture/person.ts";
import { scratch } from "./harness.ts";
import { actionOver, integration, watching } from "./platform-engine.ts";
import { answerOf } from "./registered-accounts.ts";
import { foldersIn } from "./saved-accounts.ts";
import { silentChrome } from "./silent-chrome.ts";

const closers: Array<() => Promise<unknown>> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const worldOf = async (label: string) => {
  const runtime = ManagedRuntime.make(Layer.merge(layerWith({ ports: fixedPorts }), Logger.layer([])));
  closers.push(() => runtime.dispose());
  const site = await runtime.runPromise(FixtureSite);
  const root = scratch(`measure-${label}`);
  const chrome = await silentChrome(path.join(scratch("measure-executable"), "bin"));
  closers.push(async () => chrome.restore());
  const watch = watching();
  const engine = await connectEngineAt(root, chromeBrowser(root, watch.instrument), { chromes: chrome.chromes });
  closers.push(engine.stop);
  const signsIn = async (attempt: string, silent: number) => {
    const waiting = await engine.waits(attempt);
    const windows = watch.watched().length;
    if (!("state" in waiting) || waiting.state !== "waiting") return { end: waiting, windows, closed: Date.now() };
    const generation = watch.watched().at(-1);
    const page = generation?.made.at(-1);
    if (generation === undefined || page === undefined) throw new Error("No window.");
    await settles(async () => (await evaluateIn({ generation, page }, "location.origin")) === site.origin, "The page");
    await evaluateIn({ generation, page }, signedInAs("a"));
    chrome.silence(silent);
    await closeByPerson(generation, page);
    const closed = Date.now();
    return { closed, windows, end: await engine.ends(attempt, 150_000) };
  };
  return { root, engine, chrome, watch, signsIn, call: (account: string) => answerOf(actionOver(engine.target, "tool call", { tool: "whoami", account, input: {} })) };
};

const seconds = (ms: number) => Math.round(ms / 100) / 10;

test("processes", async () => {
  const { root, engine, chrome, signsIn } = await worldOf("processes");
  const ending = signsIn(await engine.start({ integration }), 1_000);
  await settles(async () => foldersIn(root).length === 1, "The folder");
  const [folder = ""] = foldersIn(root);
  const profile = accountLayout(root, folder).profile;
  let over = false;
  void ending.then(() => (over = true));
  const seen: Array<string> = [];
  let last = "";
  const began = Date.now();
  while (!over || foldersIn(root).includes(folder)) {
    if (Date.now() - began > 150_000) break;
    const rows = await Effect.runPromise(processTable());
    const { holders, unreadable } = holdersOf(process.platform, rows, profile);
    const main = chrome.launches().filter(({ pid, silent }) => silent && alive(pid)).map(({ pid }) => pid);
    const now = JSON.stringify({ main, holders: holders.map((row) => [row.pid, /--type=([a-z-]+)/.exec(JSON.stringify(row))?.[1] ?? "main"]), unreadable: unreadable.length });
    if (now !== last && chrome.launches().some(({ silent }) => silent)) seen.push(`${seconds(Date.now() - began)} ${now}`);
    last = now;
    await Bun.sleep(20);
  }
  const { closed, end } = await ending;
  console.log(`MEASURED processes ${JSON.stringify({ closedAt: seconds(closed - began), end, launches: chrome.launches().map(({ at, silent, beside, pid }) => [seconds(at - began), silent, beside, pid]), folderGone: seconds(Date.now() - began), seen, logs: engine.logs.filter((line) => /chrome/i.test(line)) }, null, 1)}`);
}, 200_000);

test("saved account and assistant", async () => {
  const { root, engine, chrome, watch, signsIn, call } = await worldOf("saved");
  const added = await signsIn(await engine.start({ integration }), 0);
  if (!("account" in added.end)) throw new Error("Not connected.");
  const { account } = added.end;
  await settles(async () => chrome.launches().every(({ pid }) => !alive(pid)), "The end of every Chrome");
  chrome.silence(1_000);
  const at = Date.now();
  const before = chrome.launches().length;
  const silent = await call(account);
  console.log(`MEASURED assistant, every Chrome silent ${JSON.stringify({ took: seconds(Date.now() - at), silent, starts: chrome.launches().length - before })}`);
  chrome.silence(0);
  const healthy = await call(account);
  const reading = watch.watched().at(-1);
  const page = reading?.made[0];
  if (reading === undefined || page === undefined) throw new Error("No Chrome reads.");
  await evaluateIn({ generation: reading, page }, `fetch("/session", { method: "DELETE" }).then(({ status }) => status)`);
  const repair = await signsIn(await engine.start({ account }), 1_000);
  const took = seconds(Date.now() - repair.closed);
  chrome.silence(0);
  const windows = watch.watched().length;
  const again = await engine.start({ account });
  const second = await engine.waits(again);
  console.log(`MEASURED saved account ${JSON.stringify({ healthy, repair: repair.end, took, folders: foldersIn(root).length, tryAgain: second, chromesOfTryAgain: watch.watched().length - windows, call: await call(account) })}`);
}, 300_000);
