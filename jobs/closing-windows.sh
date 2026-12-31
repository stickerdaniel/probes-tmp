cat > packages/browser/test/close-all.ts <<"PROBE"
// @ts-nocheck
import { Duration, Effect, Fiber, PubSub } from "effect";
import { FixtureSite } from "../../../fixtures/site/site.ts";
import { data, opened, run, started } from "./chrome.ts";

const cases = [
  { name: "typed, the page leaves by itself, a session listens", gesture: true, listens: true, answer: undefined, by: "navigation" },
  { name: "typed, Page.close, a session listens, no answer", gesture: true, listens: true, answer: undefined, by: "Page.close" },
  { name: "typed, Page.close, a session listens, stay", gesture: true, listens: true, answer: false, by: "Page.close" },
  { name: "typed, Page.close, a session listens, leave", gesture: true, listens: true, answer: true, by: "Page.close" },
  { name: "typed, Page.close, nobody listens", gesture: true, listens: false, answer: undefined, by: "Page.close" },
  { name: "typed, Page.close, behind another tab, a session listens, no answer", gesture: true, listens: true, answer: undefined, behind: true, by: "Page.close" },
  { name: "typed, Target.closeTarget, a session listens", gesture: true, listens: true, answer: undefined, by: "Target.closeTarget" },
  { name: "typed, Target.closeTarget, nobody listens", gesture: true, listens: false, answer: undefined, by: "Target.closeTarget" },
  { name: "typed, Target.closeTarget, behind another tab, a session listens", gesture: true, listens: true, answer: undefined, behind: true, by: "Target.closeTarget" },
  { name: "hung, Page.close, a session listens", gesture: true, listens: true, answer: undefined, hangs: true, by: "Page.close" },
] as const;

const screens = () => process.platform !== "linux" ? 0 : Bun.spawnSync(["xwininfo", "-root", "-tree"]).stdout.toString().split("\n").filter((line) => /"[^"]+"/.test(line)).length;

await run(
  Effect.gen(function* () {
    const site = yield* FixtureSite;
    const b = yield* started(yield* data);
    for (const c of cases) {
      const page = yield* opened(b, site.origin);
      const log: string[] = [];
      const events = yield* b.events;
      const { sessionId: s } = yield* b.call("Target.attachToTarget", { targetId: page.targetId, flatten: true });
      if (c.listens) yield* b.call("Page.enable", {}, s);
      yield* b.call("Runtime.evaluate", { expression: `onbeforeunload = (e) => { e.preventDefault(); e.returnValue = "x"; }; document.body.innerHTML = '<input id="draft" autofocus>'; document.querySelector("#draft").focus(); 1` }, s);
      yield* b.call("Target.activateTarget", { targetId: page.targetId });
      if (c.gesture) yield* b.call("Input.dispatchKeyEvent", { type: "keyDown", key: "a", text: "a" }, s);
      yield* Effect.sleep(Duration.millis(200));
      if ("hangs" in c) yield* b.call("Runtime.evaluate", { expression: "setTimeout(() => { for (;;); }, 0); 1" }, s);
      if ("behind" in c) yield* opened(b, site.origin);
      const t0 = performance.now();
      const loop = yield* Effect.forkChild(
        Effect.forever(
          Effect.flatMap(PubSub.take(events), (e: any) =>
            Effect.gen(function* () {
              const at = Math.round(performance.now() - t0);
              if (e.method.startsWith("Page.javascriptDialog") && e.sessionId === s) {
                log.push(`${at} ${e.method.slice(5)} ${JSON.stringify(e.params)}`);
                if (e.method.endsWith("Opening") && c.answer !== undefined) {
                  const r: any = yield* Effect.result(b.call("Page.handleJavaScriptDialog", { accept: c.answer }, s));
                  log.push(`${Math.round(performance.now() - t0)} answered ${c.answer ? "leave" : "stay"}: ${r._tag}`);
                }
              }
              if (e.method === "Target.detachedFromTarget" && e.params.sessionId === s) log.push(`${at} session ended`);
            }),
          ),
        ),
      );
      const isThere = Effect.map(b.call("Target.getTargets"), ({ targetInfos }: any) => targetInfos.some((t: any) => t.targetId === page.targetId));
      const before = screens();
      const closes = (label: string) =>
        Effect.gen(function* () {
          const r: any = yield* Effect.result(label === "again" || c.by === "Target.closeTarget" ? b.call("Target.closeTarget", { targetId: page.targetId }, undefined, Duration.millis(1500)) : c.by === "navigation" ? b.call("Runtime.evaluate", { expression: `setTimeout(() => (location.href = "/open/status"), 0); 1` }, s, Duration.millis(1500)) : b.call("Page.close", {}, s, Duration.millis(1500)));
          log.push(`${Math.round(performance.now() - t0)} ${label}: ${r._tag} ${JSON.stringify(r.success ?? r.failure?._tag).slice(0, 80)}`);
          yield* Effect.sleep(Duration.millis(1200));
          log.push(`${Math.round(performance.now() - t0)} tab ${(yield* isThere) ? "OPEN" : "gone"}, windows ${before} -> ${screens()}`);
        });
      yield* closes(c.by);
      if (yield* isThere) {
        const r: any = yield* Effect.result(b.call("Runtime.evaluate", { expression: `document.querySelector("#draft").value` }, s, Duration.millis(1000)));
        log.push(`draft: ${r._tag === "Success" ? JSON.stringify(r.success.result?.value) : "NO ANSWER"}`);
        yield* closes("again");
        yield* Effect.ignore(b.call("Page.enable", {}, s, Duration.millis(500)));
        const last: any = yield* Effect.result(b.call("Page.handleJavaScriptDialog", { accept: true }, s, Duration.millis(800)));
        yield* Effect.sleep(Duration.millis(300));
        log.push(`leave afterwards: ${last._tag} ${last.failure?.detail ?? ""}, tab ${(yield* isThere) ? "OPEN" : "gone"}`);
      }
      yield* Fiber.interrupt(loop);
      console.log(`## ${c.name}\n  ${log.join("\n  ")}`);
    }
  }),
);
process.exit(0);
PROBE
bash .github/chrome-stable.sh
bun packages/browser/test/close-all.ts | tee closing.txt
grep -c "^## " closing.txt
