import { mkdtempSync, realpathSync } from "node:fs";
import path from "node:path";
import { Effect, Layer, Logger } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { actionOver, errorClassOf, integration, mcpAt, servesFrom, testEndpoint } from "./platform-engine.ts";
import { writeFileSync } from "node:fs";
import { grantedIn, joinedIn } from "./registered-accounts.ts";
import { membersOf, running, type Scope, signal } from "./freeze-processes.ts";
const [part = "", scopeName = "browser"] = process.argv.slice(2);
const scope = scopeName as Scope;
const rounds = Number(process.env.ROUNDS ?? "3");
const now = () => Math.round(performance.now());
const temp = () => realpathSync(mkdtempSync("/tmp/fz-"));
const report = (name: string, data: unknown) => console.log(`RESULT ${name} ${scope} ${JSON.stringify(data)}`);
const wait = async (f: () => boolean, ms = 60_000) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await Bun.sleep(20); } return false; };
const child = path.join(import.meta.dir, "freeze-child.ts");
const boot = async (root: string) => {
  const target = testEndpoint(temp()); servesFrom(target, root);
  const p = Bun.spawn([process.execPath, child, root, JSON.stringify(target)], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  const lines: string[] = [];
  void (async () => { let t = ""; const d = new TextDecoder(); for await (const c of p.stdout) { t += d.decode(c, { stream: true }); let i; while ((i = t.indexOf("\n")) >= 0) { lines.push(t.slice(0, i)); t = t.slice(i + 1); } } })();
  let err = ""; void (async () => { err = await new Response(p.stderr).text(); })();
  if (!(await wait(() => lines.includes("listening") || p.exitCode !== null, 90_000)) || p.exitCode !== null) throw new Error(`no engine ${lines.join("|")} ${err.slice(0, 800)}`);
  const of = (word: string) => lines.filter((l) => l.startsWith(`${word} `)).map((l) => l.slice(word.length + 1));
  const tell = (command: object) => { p.stdin.write(`${JSON.stringify(command)}\n`); void p.stdin.flush(); };
  return { root, target, p, lines, of, tell, chromes: () => of("chrome").map(Number) };
};
type Engine = Awaited<ReturnType<typeof boot>>;
const clientOf = async (e: Engine, account: string) => {
  const c = await mcpAt(e.target, "default");
  return { close: () => c.close(), call: async (name: string, args: Record<string, any> = {}, within = 200_000) => {
    const t = now();
    const r = await Promise.race([c.called(name, { account, ...args }), Bun.sleep(within).then(() => undefined)]);
    if (r === undefined) return { ms: now() - t, answer: "NO ANSWER" };
    const content: any = r.result?.["structuredContent"]; const meta: any = r.result?.["_meta"];
    return { ms: now() - t, answer: r.error?.code ?? errorClassOf(r) ?? "ok", ...(meta?.["ownmcp/observation"] ? { source: meta["ownmcp/observation"].source } : {}), ...(name === "ownmcp_attempt_show" ? { state: content?.state } : {}) };
  } };
};
const act = async (e: Engine, name: any, input: any) => { const t = now(); const r: any = await actionOver(e.target, name, input); return { ms: now() - t, r: r.success ?? r.failure }; };
const fresh = async () => {
  const root = temp(); const [account = ""] = await joinedIn(root, 1); grantedIn(root, { [account]: "readWrite" });
  const e = await boot(root); const c = await clientOf(e, account);
  const first = [await c.call("whoami"), await c.call("get_conversation", { id: "c-1" }), await c.call("whoami")];
  const pid = e.chromes()[0]!;
  return { root, account, e, c, first, pid, family: membersOf(pid, "all") };
};
const freeze = (pid: number, s: Scope = scope) => { const pids = membersOf(pid, s); signal(pids, "SIGSTOP"); return pids; };
const leave = async (e: Engine) => { const t = now(); e.p.stdin.end(); await Promise.race([e.p.exited, Bun.sleep(60_000)]); const out = { ms: now() - t, code: e.p.exitCode }; if (e.p.exitCode === null) e.p.kill("SIGKILL"); return out; };
const clean = async (e: Engine, pids: number[]) => { await leave(e); for (const p of pids) try { process.kill(p, "SIGKILL"); } catch {} };
let site: any;
const get = <A>(effect: any) => Effect.runPromise(effect) as Promise<A>;
const sends = async () => { const c = await get<any>(site.count("send")); return c.requests as number; };
const applied = async () => (await get<any[]>(site.messages("a", "c-1"))).filter((m: any) => String(m.text).startsWith("frozen ")).length;
const untilOk = async (c: Awaited<ReturnType<typeof clientOf>>, ms = 180_000) => { const t = now(); const seen: any[] = []; while (now() - t < ms) { const r = await c.call("whoami"); seen.push(r); if (r.answer === "ok") return { ms: now() - t, seen }; await Bun.sleep(500); } return { ms: "never", seen: seen.slice(-3) }; };

const reads = async () => {
  for (let i = 1; i <= rounds; i++) {
    const w = await fresh(); freeze(w.pid);
    const after = []; for (let k = 0; k < 4; k++) after.push(await w.c.call("whoami"));
    after.push({ cached: await w.c.call("get_conversation", { id: "c-1" }) } as any, { cachedFresh: await w.c.call("get_conversation", { id: "c-1", fresh: true }) } as any);
    const together = await Promise.all([w.c.call("whoami"), w.c.call("whoami"), w.c.call("whoami")]);
    report(`1-idle#${i}`, { first: w.first, after, together, chromes: w.e.chromes().length, alive: running([w.pid]).length === 1 });
    signal(w.family, "SIGCONT"); await Bun.sleep(1500); report(`1-thawed#${i}`, { after: await w.c.call("whoami"), chromes: w.e.chromes().length });
    await clean(w.e, w.family);
  }
  for (let i = 1; i <= rounds; i++) {
    const w = await fresh(); w.e.tell({ arm: { scope, needle: '"send":true' } }); await wait(() => w.e.lines.includes("armed"));
    const held = await w.c.call("whoami"); const next = [await w.c.call("whoami"), await w.c.call("whoami")];
    report(`1-inflight#${i}`, { froze: w.e.of("froze").length, held, next, chromes: w.e.chromes().length, stopped: w.e.of("stopped"), alive: running([w.pid]).length });
    await clean(w.e, [...w.family, ...w.e.chromes()]);
  }
};
const outcomeOf = async (w: Awaited<ReturnType<typeof fresh>>, started: number, recovered: any) => ({ total: now() - started, recovered, chromes: w.e.chromes().length, stopped: w.e.of("stopped"), left: running(w.family).length });
const ways = async () => {
  for (let i = 1; i <= rounds; i++) {
    for (const gap of [0, 15_000]) {
      const w = await fresh(); freeze(w.pid); const t = now();
      const pause = await act(w.e, "account pause", { account: w.account }); await Bun.sleep(gap);
      const resume = await act(w.e, "account resume", { account: w.account });
      report(`3-pause-gap${gap}#${i}`, { pause, resume, ...(await outcomeOf(w, t, await untilOk(w.c))) }); await clean(w.e, [...w.family, ...w.e.chromes()]);
    }
    {
      const w = await fresh(); freeze(w.pid); const t = now();
      const steps: any[] = []; let reply = await act(w.e, "account connect", { account: w.account }); const attempt = reply.r?.attempt; let signed = false;
      for (;;) {
        steps.push([now() - t, reply.r?.state ?? reply.r?._tag ?? reply.r]);
        const state = reply.r?.state; if (state === "waiting" && !signed) { signed = true; await Bun.sleep(1000); w.e.tell({ signin: true }); }
        if (state === undefined || state === "connected" || state === "cancelled" || now() - t > 170_000) break;
        reply = await act(w.e, "account connect", { form: "follow", attempt, state });
      }
      const mid = now() - t;
      report(`3-connect#${i}`, { steps, mid, signin: [...w.e.of("signedin"), ...w.e.of("signinfailed")], ...(await outcomeOf(w, t, await untilOk(w.c, 60_000))) }); await clean(w.e, [...w.family, ...w.e.chromes()]);
    }
    {
      const w = await fresh(); freeze(w.pid); const t = now(); const quit = await leave(w.e); const left = running(w.family).length; const stopped = w.e.of("stopped"); const log = w.e.lines.at(-1)?.slice(0, 400);
      const e = await boot(w.root); const opened = now() - t; const c = await clientOf(e, w.account); const recovered = await untilOk(c);
      report(`3-quit#${i}`, { quit, left, stopped, log, opened, total: now() - t, recovered, leftLater: running(w.family).length }); await clean(e, [...w.family, ...e.chromes()]);
    }
    {
      const w = await fresh(); freeze(w.pid); const t = now(); w.e.p.kill("SIGKILL"); await w.e.p.exited; const left = running(w.family).length;
      const e = await boot(w.root); const c = await clientOf(e, w.account); const recovered = await untilOk(c);
      report(`3-killed-engine#${i}`, { left, total: now() - t, recovered, leftLater: running(w.family).length }); await clean(e, [...w.family, ...e.chromes()]);
    }
  }
};
const follow = async (e: Engine, input: any, t: number, still: boolean) => {
  const steps: any[] = []; let reply = await act(e, "account connect", input); const attempt = reply.r?.attempt; let told = still;
  for (;;) {
    steps.push([now() - t, reply.r?.state ?? reply.r?._tag ?? reply.r, reply.r?.finish]);
    const state = reply.r?.state; if (state === "waiting" && !told) { told = true; e.tell({ signin: true }); }
    if (state === undefined || state === "connected" || state === "cancelled" || now() - t > 170_000) return { steps, account: reply.r?.account as string };
    reply = await act(e, "account connect", { form: "follow", attempt, state });
  }
};
const added = async () => {
  const root = temp();
  writeFileSync(path.join(root, "profiles.json"), JSON.stringify({ profiles: [{ id: "default", desktopControl: true }], grants: [{ principal: { entry: "stdio", profile: "default" }, selection: { kind: "allAccounts", defaultLevel: "readWrite" }, newTools: "level", known: [], entries: [] }] }));
  const e = await boot(root); const made = await follow(e, { integration }, now(), false); const c = await clientOf(e, made.account);
  const first = [await c.call("whoami"), await c.call("whoami")]; const pid = e.chromes().at(-1)!;
  return { root, account: made.account, e, c, first, pid, family: membersOf(pid, "all"), made };
};
const connect = async () => {
  for (let i = 0; i <= rounds; i++) {
    const w = await added(); const before = w.e.of("stopped").length; if (i > 0) freeze(w.pid); const t = now();
    const { steps } = await follow(w.e, { account: w.account }, t, false); const settled = now() - t; const read = await w.c.call("whoami");
    report(`3-connect-${i === 0 ? "healthy" : "frozen"}#${i}`, { made: w.made.steps.at(-1), first: w.first, steps, settled, read, window: [...w.e.of("signedin"), ...w.e.of("closed"), ...w.e.of("signinfailed")], chromes: w.e.chromes().length, stopped: w.e.of("stopped").slice(before), left: running(w.family).length }); await clean(w.e, [...w.family, ...w.e.chromes()]);
  }
};
const replaced = async (w: Awaited<ReturnType<typeof fresh>>, during?: () => void) => { const t = now(); const pausing = act(w.e, "account pause", { account: w.account }); if (during) { await Bun.sleep(300); during(); } await pausing; await wait(() => w.e.of("stopped").length > 0, 40_000); await act(w.e, "account resume", { account: w.account }); const r = await untilOk(w.c, 60_000); return { ms: now() - t, ok: r.ms !== "never" }; };
const writes = async () => {
  let n = 0;
  const cases = scope === "networkonly" ? ["thaw70"] : scope === "network" ? ["thaw70", "replace"] : ["replace", "thawAfterAnswer", "thawWhileReplaced", "thaw20", "afterSite"];
  for (let i = 1; i <= rounds; i++) for (const name of cases) {
    const w = await fresh(); const text = `frozen ${scope} ${name} ${i} ${++n}`; const intentId = `i-${n}`; const s0 = await sends(); const a0 = await applied();
    const input = { conversation: "c-1", text, intentId };
    let hold: any;
    if (name === "afterSite") hold = await get(site.hold("send", "after")); else { w.e.tell({ arm: { scope, needle: text } }); await wait(() => w.e.lines.includes("armed")); }
    const answering = w.c.call("send_message", input); const t = now();
    let frozenAt: number | undefined;
    if (name === "afterSite") { await wait(() => false, 1); for (let k = 0; k < 500 && (await sends()) === s0; k++) await Bun.sleep(20); await Bun.sleep(300); freeze(w.pid); frozenAt = now() - t; }
    else { await wait(() => w.e.of("froze").length > 0, 60_000); frozenAt = now() - t; }
    const all = membersOf(w.pid, "all"); const count = async () => ({ sends: (await sends()) - s0, applied: (await applied()) - a0 });
    const out: any = { frozenAt };
    if (name === "thaw20") { await Bun.sleep(20_000); signal(all, "SIGCONT"); }
    if (name === "thaw70") { await Bun.sleep(70_000); out.before = await count(); signal(all, "SIGCONT"); }
    out.answer = await answering; out.atAnswer = await count();
    out.shown = await w.c.call("ownmcp_attempt_show", { tool: "send_message", intentId });
    if (hold) await get(hold.release);
    if (name === "thawAfterAnswer") { signal(all, "SIGCONT"); await Bun.sleep(10_000); out.afterThaw = await count(); }
    out.replaced = await replaced(w, name === "thawWhileReplaced" ? () => signal(all, "SIGCONT") : undefined);
    await Bun.sleep(5000); out.afterReplace = await count();
    out.again = await w.c.call("send_message", input); await Bun.sleep(1000); out.afterAgain = await count();
    out.shownLater = await w.c.call("ownmcp_attempt_show", { tool: "send_message", intentId }); out.stopped = w.e.of("stopped"); out.left = running(all).length; out.chromes = w.e.chromes().length;
    report(`4-${name}#${i}`, out); await clean(w.e, [...all, ...w.e.chromes()]);
  }
};
const long = async () => {
  const minutes = Number(process.env.MINUTES ?? "35"); const polled = process.env.POLLED === "yes";
  await Promise.all((["browser", "all"] as Scope[]).map(async (s) => {
    const w = await fresh(); freeze(w.pid, s); const t = now(); const seen: any[] = []; let gone: number | undefined;
    while (now() - t < minutes * 60_000) {
      if (polled) { const r = await w.c.call("whoami"); seen.push([Math.round((now() - t) / 1000), r.answer, r.ms]); }
      if (gone === undefined && running([w.pid]).length === 0) gone = now() - t;
      await Bun.sleep(polled ? Math.max(0, 60_000 - ((now() - t) % 60_000)) : 10_000);
    }
    const last = [await w.c.call("whoami"), await w.c.call("whoami")]; const chromes = w.e.chromes().length; const alive = running(w.family).length;
    signal(w.family, "SIGCONT"); await Bun.sleep(3000); const thawed = await w.c.call("whoami");
    report(`2-${polled ? "polled" : "silent"}-${s}`, { minutes, gone, calls: seen.length, answers: seen.reduce((a: any, [, x]) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {}), ms: [Math.min(...seen.map((x) => x[2])), Math.max(...seen.map((x) => x[2]))], last, chromes, alive, family: w.family.length, stopped: w.e.of("stopped"), thawed }); await clean(w.e, w.family);
  }));
};
const alone = async () => {
  for (let i = 1; i <= rounds; i++) {
    const w = await fresh(); const pids = freeze(w.pid); const after = []; for (let k = 0; k < 3; k++) after.push(await w.c.call("whoami"));
    const frozenChromes = w.e.chromes().length; signal(w.family, "SIGCONT"); await Bun.sleep(1500);
    report(`5-alone#${i}`, { first: w.first, stopped: pids.length, after, chromes: frozenChromes, thawed: await w.c.call("whoami") }); await clean(w.e, w.family);
  }
};
const guarded = async (f: () => Promise<void>) => { try { await f(); } catch (e) { report("ERROR", String((e as Error).stack ?? e).slice(0, 1500)); process.exitCode = 1; } };
await Effect.runPromise(Effect.scoped(Effect.gen(function* () { site = yield* FixtureSite; yield* Effect.promise(() => guarded({ reads, ways, writes, long, connect, alone }[part as "reads"])); })).pipe(Effect.provide(Layer.merge(layerWith({ ports: fixedPorts }), Logger.layer([])))) as any);
console.log("DONE"); process.exit(process.exitCode ?? 0);
