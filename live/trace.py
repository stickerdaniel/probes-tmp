import re
p='apps/engine/test/live-reads.ts'
s=open(p,encoding='utf-8').read()
def sub(a,b,n=1):
    global s
    assert s.count(a)>=1,(a,s.count(a))
    s=s.replace(a,b) if n==0 else s.replace(a,b,n)
sub('const lookWithin = Duration.seconds(1);','''const lookWithin = Duration.seconds(1);
const T = (...a: ReadonlyArray<unknown>) => console.log("TR", performance.now().toFixed(1), ...a);
const brief = (e: unknown) => { const m = e as { method?: string; sessionId?: string; params?: any }; const p = m.params ?? {}; const i = p.targetInfo; return [m.method, (m.sessionId ?? "-").slice(0, 4), i ? `${i.type} ${i.targetId.slice(0, 4)} ${i.url} att=${i.attached}` : "", p.sessionId ? `s=${p.sessionId.slice(0, 4)} wait=${p.waitingForDebugger}` : "", p.targetId ? p.targetId.slice(0, 4) : "", p.entry ? `${p.entry.source} ${p.entry.text} ${p.entry.url} ${p.entry.networkRequestId}` : "", p.frame ? `${p.frame.url}` : "", p.response ? `${p.response.status} ${p.response.url}` : ""].filter(Boolean).join(" "); };''')
sub('''  const instrument: Instrument = (_, chrome) =>
    Effect.gen(function* () {''','''  const instrument: Instrument = (_, raw) =>
    Effect.gen(function* () {
      const chrome = { ...raw, call: ((method: string, params?: any, sessionId?: string, within?: any) => { const n = Math.random().toString(36).slice(2, 6); const isLook = params?.worldName === "ownmcp-live" || String(params?.expression ?? "").includes("responseStatus"); return Effect.suspend(() => { T(">", n, method, (sessionId ?? "-").slice(0, 4), JSON.stringify(params ?? {}).slice(0, isLook ? 40 : 160)); return Effect.onExit(raw.call(method, params, sessionId, within), (x) => Effect.sync(() => T("<", n, method, x._tag, JSON.stringify(x._tag === "Success" ? x.value : x.cause).slice(0, 200)))); }); }) as typeof raw.call };''')
sub('''        Effect.map(PubSub.take(events), (event) => {''','''        Effect.map(PubSub.take(events), (event) => {
          T("E", brief(event));''')
sub('''  const stop = (reason: string) => {
    stopped ??= reason;''','''  const stop = (reason: string) => {
    T("STOP", reason);
    stopped ??= reason;''')
open(p,'w',encoding='utf-8',newline='\n').write(s)
p='apps/engine/test/fixture/live-reads.ts'
s=open(p,encoding='utf-8').read()
a=s.index('a first page that refuses and leaves at once')
h,t=s[:a],s[a:]
old='          if (method === "GET" && fromEngine(url)) requests += 1;\n'
assert old in t
t=t.replace(old,'          console.log("TR", performance.now().toFixed(1), "SITE", method, url.pathname + url.search);\n'+old,1)
old='      lines.length = 0;\n      const ended = await front.during(rule'
assert old in t
t=t.replace(old,'      console.log("TR", performance.now().toFixed(1), "=====", name, passed);\n'+old,1)
old='      return { ended, requests, said: lines.find((line) => line.startsWith("Stopped")) };'
assert old in t
t=t.replace(old,'      console.log("TR", performance.now().toFixed(1), "RESULT", name, ended, requests);\n'+old,1)
open(p,'w',encoding='utf-8',newline='\n').write(h+t)
