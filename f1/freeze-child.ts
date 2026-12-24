import type { Endpoint } from "../src/endpoint.ts";
import { Effect } from "effect";
import { platformAt, runDaemon } from "./platform-engine.ts";
import { chromeAs } from "./registered-accounts.ts";
import { membersOf, type Scope, signal } from "./freeze-processes.ts";
const [root = "", target = ""] = process.argv.slice(2);
const endpoint: Endpoint = JSON.parse(target);
const say = (line: string) => process.stdout.write(`${line}\n`);
let armed: { scope: Scope; needle: string } | undefined;
const generations: any[] = [];
const session = `fetch("/session", { method: "POST", body: JSON.stringify({ account: "a" }) }).then(({ status }) => status)`;
const signIn = (tab: any): any => Effect.asVoid(tab.evaluate(session));
const instrument = (_: string, chrome: any): any => Effect.sync(() => {
  generations.push(chrome);
  say(`chrome ${chrome.pid}`);
  Effect.runFork(Effect.flatMap(chrome.stopped, (s: any) => Effect.sync(() => say(`stopped ${chrome.pid} ${JSON.stringify(s)}`))) as any);
  return { ...chrome, call: (method: string, params: any, ...rest: any[]) => Effect.suspend(() => {
    const expression = String(params?.expression ?? "");
    const now = armed;
    if (now === undefined || method !== "Runtime.evaluate" || !expression.includes('"send":true') || !expression.includes(now.needle)) return chrome.call(method, params, ...rest);
    armed = undefined;
    const pids = membersOf(chrome.pid, now.scope);
    signal(pids, "SIGSTOP");
    say(`froze ${JSON.stringify(pids)}`);
    if (now.scope === "network") setTimeout(() => { const all = membersOf(chrome.pid, "all"); signal(all, "SIGSTOP"); say(`frozeall ${JSON.stringify(all)}`); }, 700);
    return chrome.call(method, params, ...rest);
  }) };
});
const signInWindow = async () => {
  const chrome = generations.at(-1);
  const call = (method: string, params?: object, sessionId?: string) => Effect.runPromise(chrome.call(method, params, sessionId)) as Promise<any>;
  const { targetInfos } = await call("Target.getTargets", {});
  const page = targetInfos.find((t: any) => t.type === "page" && t.url.startsWith("http://127.0.0.1:"));
  const { sessionId } = await call("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  const r = await call("Runtime.evaluate", { expression: `${session}.then((s) => { location.href = "/"; return s; })`, awaitPromise: true, returnByValue: true }, sessionId);
  say(`signedin ${JSON.stringify(r.result)}`);
  await Bun.sleep(1500);
  const { targetInfos: open } = await call("Target.getTargets", {});
  for (const t of open.filter((x: any) => x.type === "page")) await call("Target.closeTarget", { targetId: t.targetId }).catch(() => undefined);
  say(`closed ${open.length}`);
};
const engine = runDaemon(platformAt(root).place, endpoint, undefined, chromeAs(root, "a", signIn as any, instrument));
const early = await Promise.race([engine.announced.then(() => undefined), engine.exit]);
if (early !== undefined) { say(`early ${JSON.stringify(engine.logs)}`); process.exit(1); }
say("listening");
void (async () => {
  let text = ""; const d = new TextDecoder();
  for await (const c of Bun.stdin.stream()) {
    text += d.decode(c, { stream: true });
    for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n")) {
      const command = JSON.parse(text.slice(0, i)); text = text.slice(i + 1);
      if (command.arm) { armed = command.arm; say("armed"); }
      if (command.signin) void signInWindow().catch((e) => say(`signinfailed ${String(e).slice(0, 200)}`));
      if (command.logs) say(`logs ${JSON.stringify(engine.logs.slice(-12))}`);
    }
  }
  void engine.stop();
})();
const exit = await engine.exit;
say(`exit ${exit._tag} ${JSON.stringify(engine.logs.slice(-12))}`);
process.exit(0);
