import { memoryCustodian } from "@ownmcp/core/redact";
import { FixtureSite } from "@ownmcp/fixture-site";
import { test } from "bun:test";
import { Duration, Effect } from "effect";
import { makeMarks, record } from "../authoring/recorder.ts";
import { data, opened, run, started } from "./chrome.ts";
import { mixed } from "./feed.ts";

const clicks = { ctrl: { button: "left", buttons: 1, modifiers: process.platform === "darwin" ? 4 : 2 }, shift: { button: "left", buttons: 1, modifiers: 8 }, middle: { button: "middle", buttons: 4 } };

for (let round = 0; round < 5; round += 1)
  for (const [name, click] of Object.entries(clicks))
    for (const heard of [true, false])
      test(`${round} ${name} ${heard}`, async () => {
        const line = await run(
          Effect.gen(function* () {
            const site = yield* FixtureSite;
            const browser = yield* started(yield* data);
            const page = yield* opened(browser, site.origin);
            yield* page.evaluate(`location.href = "/typing"`);
            yield* page.until(`location.pathname === "/typing" && document.readyState === "complete"`);
            const asks = `<script>setInterval(() => fetch(${JSON.stringify(`${site.origin}/open/status`)}, { headers: { authorization: "Bearer ${mixed}" } }), 100)</script>`;
            const link = `Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([${JSON.stringify(asks).replaceAll("<", "\\u003c")}], { type: "text/html" })), textContent: "x", style: "position:fixed;inset:0;z-index:9" })`;
            const act = Effect.gen(function* () {
              yield* page.evaluate(`document.body.append(${link})`);
              const at = Date.now(); const seen: Array<string> = [];
              yield* page.evaluate(`globalThis.hits = []; for (const name of ["mousedown", "mouseup", "click", "auxclick"]) addEventListener(name, (event) => void hits.push(name + ":" + event.target.localName), true)`);
              for (let tries = 0; tries < 20; tries += 1) {
                for (const type of ["mousePressed", "mouseReleased"]) yield* browser.call("Input.dispatchMouseEvent", { type, x: 50, y: 50, clickCount: 1, ...click }, page.sessionId);
                const hits = String(yield* page.evaluate(`hits.join()`));
                seen.push(`click ${Date.now() - at} [${hits}]`);
                if (hits.includes("click")) break;
              }
              let last = 0; let tab = "";
              while (Date.now() - at < 20000 && last < 5) {
                const { requests } = yield* site.count("status");
                if (requests !== last) { last = requests; seen.push(`${requests}@${Date.now() - at}`); }
                if (tab === "") {
                  const all = (yield* browser.call("Target.getTargets", {})) as { targetInfos: Array<{ targetId: string; url: string; type: string }> };
                  const found = all.targetInfos.find(({ url, type }) => type === "page" && url.startsWith("blob:"));
                  if (found) { tab = found.targetId; seen.push(`tab@${Date.now() - at}`); }
                }
                yield* Effect.sleep(Duration.millis(20));
              }
              if (last < 5 && tab !== "") {
                const { sessionId } = (yield* browser.call("Target.attachToTarget", { targetId: tab, flatten: true })) as { sessionId: string };
                const state = yield* Effect.timeoutOption(browser.call("Runtime.evaluate", { expression: "JSON.stringify([document.readyState, document.visibilityState, Math.round(performance.now()), performance.getEntriesByType('resource').map((e) => [Math.round(e.startTime), Math.round(e.duration)])])", returnByValue: true }, sessionId), Duration.seconds(5));
                seen.push(JSON.stringify(state));
              }
              return seen.join(" ");
            });
            if (!heard) return yield* act;
            return yield* Effect.scoped(Effect.gen(function* () {
              const recorder = yield* record<never>({ generation: browser, target: page.targetId, navigates: false, typed: [], required: ["accounts"], custodians: Effect.succeed([memoryCustodian("accounts", [])]), marks: makeMarks("s"), sink: { request: () => Effect.void, observed: () => Effect.void, stopped: Effect.never } });
              const startedAt = Date.now();
              const seen = yield* act;
              const receipt = yield* recorder.end({ startedAt, listeners: [] });
              return `${seen} unheard ${receipt.unheard}`;
            }));
          }),
        );
        console.log(`MEASURED ${name} ${heard ? "recorded" : "alone"}: ${line}`);
      }, 60000);
