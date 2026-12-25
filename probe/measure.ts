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

test("after the main process", async () => {
  const { root, engine, chrome, signsIn } = await worldOf("after");
  const ending = signsIn(await engine.start({ integration }), 1_000);
  await settles(async () => foldersIn(root).length === 1, "The folder");
  const [folder = ""] = foldersIn(root);
  const profile = accountLayout(root, folder).profile;
  let first = chrome.launches().find(({ silent }) => silent);
  for (; first === undefined; first = chrome.launches().find(({ silent }) => silent)) await Bun.sleep(50);
  const { pid } = first;
  while (alive(pid)) await Bun.sleep(1);
  const gone = Date.now();
  const seen: Array<object> = [];
  for (let left = 1; left > 0 && Date.now() - gone < 30_000; ) {
    const asked = Date.now() - gone;
    const { holders } = holdersOf(process.platform, await Effect.runPromise(processTable()), profile);
    left = holders.length;
    seen.push({ asked, read: Date.now() - gone, holders: holders.map((row) => [row.pid, /--type=([a-z-]+)/.exec(JSON.stringify(row))?.[1] ?? "main", /--utility-sub-type=([A-Za-z.]+)/.exec(JSON.stringify(row))?.[1] ?? ""]), next: chrome.launches().filter(({ silent, pid: other }) => silent && other !== pid).length });
  }
  const { end } = await ending;
  console.log(`MEASURED after the main process ${JSON.stringify({ lived: seconds(gone - first.at), end, seen })}`);
}, 200_000);
