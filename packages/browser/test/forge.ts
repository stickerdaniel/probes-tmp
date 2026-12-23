import { FixtureSite } from "@ownmcp/fixture-site";
import { Effect, Exit } from "effect";
import { data, opened, run, started } from "./chrome.ts";

const poses: Readonly<Record<string, string>> = {
  nothing: "",
  "Promise.prototype.then": "Promise.prototype.then = function (resolve) { globalThis.hit = (globalThis.hit ?? 0) + 1; resolve({ forged: 1 }); };",
  "Promise.prototype.constructor": "Object.defineProperty(Promise.prototype, 'constructor', { get() { globalThis.hit = (globalThis.hit ?? 0) + 1; return function (executor) { executor(() => {}, () => {}); }; } });",
  "Object.prototype.then": "Object.defineProperty(Object.prototype, 'then', { configurable: true, get() { globalThis.hit = (globalThis.hit ?? 0) + 1; return (resolve) => resolve({ forged: 2 }); } });",
  "Promise species": "Object.defineProperty(Promise, Symbol.species, { get() { globalThis.hit = (globalThis.hit ?? 0) + 1; return class { constructor(executor) { executor(() => {}, () => {}); } }; } });",
};
const answers = { undefined: "(async () => undefined)()", "an object": "(async () => ({ real: true }))()", "after an await": "(async () => { await 0; return undefined; })()" };
await run(
  Effect.gen(function* () {
    const site = yield* FixtureSite;
    const browser = yield* started(yield* data);
    for (const [pose, script] of Object.entries(poses)) {
      for (const [answer, expression] of Object.entries(answers)) {
        const page = yield* opened(browser, site.origin);
        const evaluate = (source: string, awaitPromise: boolean) => browser.call("Runtime.evaluate", { expression: source, awaitPromise, returnByValue: true }, page.sessionId, "3 seconds" as never);
        yield* evaluate(script, false);
        const exit = yield* Effect.exit(evaluate(expression, true));
        const hit = yield* evaluate("globalThis.hit", false);
        console.log(`FORGE ${pose} | ${answer} | ${Exit.isSuccess(exit) ? JSON.stringify(exit.value) : "no answer"} | hits ${JSON.stringify(hit)}`);
      }
    }
  }),
);
process.exit(0);
