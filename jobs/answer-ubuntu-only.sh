cat > packages/browser/test/last-answer.ts <<"PROBE"
import { cpus } from "node:os";
import { Effect, PubSub } from "effect";
import { data, opened, run, started } from "./chrome.ts";
const code = {
  idle: "onmessage = () => {};",
  tasks: "const t = () => { const b = performance.now(); while (performance.now() - b < 100); setTimeout(t, 5); }; t();",
  long: "const t = () => { const b = performance.now(); while (performance.now() - b < 500); setTimeout(t, 50); }; t();",
  starting: `${"const f = (a) => a * 2 + 1;".replace("f", "f0")}\n${Array.from({ length: 40_000 }, (_, i) => `function g${i}(a) { return a + ${i} + "some words of a real script"; }`).join("\n")}`,
} as const;
type Kind = keyof typeof code;
const page = "<!doctype html><title>Own</title>";
const server = Bun.serve({ port: 0, hostname: "0.0.0.0", fetch: (request) => {
  const url = new URL(request.url);
  const kind = (url.searchParams.get("kind") ?? "idle") as Kind;
  if (url.pathname === "/worker") return new Response(code[kind], { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });
  if (url.pathname === "/frame") return new Response(`${page}<script src="/worker?kind=${kind}"></script>`, { headers: { "content-type": "text/html" } });
  return new Response(page, { headers: { "content-type": "text/html" } });
} });
const origin = `http://127.0.0.1:${server.port}`;
const away = `http://localhost:${server.port}`;
const rounds = Number(process.env.ROUNDS ?? 10);
const burners = (count: number) => Array.from({ length: count }, () => Bun.spawn([process.execPath, "-e", "const b = Date.now(); while (Date.now() - b < 240000);"], { stdout: "ignore", stderr: "ignore" }));
const at = (list: ReadonlyArray<number>, share: number) => list[Math.min(list.length - 1, Math.floor(list.length * share))]?.toFixed(0);
const cases: ReadonlyArray<readonly [string, Kind, number]> = [["worker", "idle", 1], ["worker", "idle", 10], ["worker", "tasks", 2], ["worker", "long", 2], ["worker", "starting", 4], ["iframe", "idle", 1], ["iframe", "idle", 5], ["iframe", "tasks", 2], ["iframe", "long", 2], ["iframe", "starting", 3]];
const measured = (load: string) => run(Effect.gen(function* () {
  const browser = yield* started(yield* data);
  for (const [what, kind, count] of cases) {
    const took: Array<number> = [];
    let [silent, wanted] = [0, 0];
    for (let round = 0; round < rounds; round += 1) {
      const seen = yield* Effect.scoped(Effect.gen(function* () {
        const events = yield* browser.events;
        const tab = yield* opened(browser, origin);
        yield* browser.call("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, tab.sessionId);
        yield* tab.evaluate(what === "worker" ? `globalThis.kept = Array.from({ length: ${count} }, () => new Worker("/worker?kind=${kind}")); 1` : `for (let i = 0; i < ${count}; i += 1) { const f = document.createElement("iframe"); f.src = "${away}/frame?kind=${kind}&i=" + i; document.body.append(f); } 1`);
        yield* Effect.sleep(kind === "starting" ? 150 : 1200);
        const sessions = new Set<string>();
        for (const event of yield* PubSub.takeUpTo(events, Number.POSITIVE_INFINITY)) if (event.method === "Target.attachedToTarget" && event.sessionId === tab.sessionId) sessions.add((event.params as { sessionId: string }).sessionId);
        const answers = yield* Effect.forEach([...sessions], (of) => Effect.suspend(() => {
          const since = performance.now();
          return Effect.match(Effect.andThen(browser.call("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, of), browser.call("Runtime.evaluate", { expression: "0" }, of)).pipe(Effect.timeout("20 seconds")), { onSuccess: () => performance.now() - since, onFailure: () => undefined });
        }), { concurrency: "unbounded" });
        yield* Effect.ignore(browser.call("Target.closeTarget", { targetId: tab.targetId }));
        return answers;
      }));
      wanted += what === "worker" ? count : 1;
      for (const one of seen) if (one === undefined) silent += 1; else took.push(one);
    }
    took.sort((a, b) => a - b);
    console.log(`LAST ${process.platform} | ${load} | ${what} | ${kind} x${count} | answers ${took.length} of at least ${wanted}, silent ${silent} | median ${at(took, 0.5)} p95 ${at(took, 0.95)} max ${at(took, 1)} ms`);
  }
}));
if (process.env.LOAD === "0") await measured("free");
else { const all = burners(cpus().length * 2); await measured(`${all.length} busy processes on ${cpus().length} cores`).finally(() => all.forEach((one) => one.kill())); }
process.exit(0);
PROBE
sudo apt-get install -y -q --no-install-recommends xvfb xauth >/dev/null
bash .github/chrome-stable.sh
ROUNDS=10 LOAD=only xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun packages/browser/test/last-answer.ts
