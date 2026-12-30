import { connect } from "node:net";
import { Effect, startSite, signIn, openEvents, openFrames, ids, within } from "./lib.ts";
const up = "connection: Upgrade\r\nupgrade: websocket\r\nsec-websocket-version: 13\r\nsec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n";
const raw = (o: string, kind: string, cookie: string) => {
  const s = connect({ port: Number(new URL(o).port), host: "127.0.0.1" });
  const st = { bytes: 0, end: false, close: false, err: "" };
  s.on("data", (d) => { st.bytes += d.length; }); s.on("end", () => (st.end = true)); s.on("close", () => (st.close = true)); s.on("error", (e: any) => (st.err = e.code));
  s.write(`GET /api/${kind}?after=0 HTTP/1.1\r\nhost: site\r\ncookie: ${cookie}\r\n${kind === "socket" ? up : ""}\r\n`);
  return { s, st };
};
const scene = async (name: string, body: (x: any) => Promise<unknown>) => {
  const { site, run, close } = await startSite();
  const { cookie } = await signIn(site.transportOrigin, "a");
  const t = performance.now();
  try { console.log(name, JSON.stringify(await within(body({ site, live: site.live, run, cookie, o: site.transportOrigin }), 20000))); } catch (e) { console.log(name, "THREW", String(e)); }
  console.log("   close:", await within(close().then(() => "ok")), Math.round(performance.now() - t), "ms");
};
const big = "x".repeat(1_000_000);
const fill = async (run: any, live: any, n: number) => { for (let i = 0; i < n; i++) await run(live.append("a", { body: big })); };
for (const kind of ["events", "socket"]) {
  for (const n of [1, 6, 30]) await scene(`${kind}: slow client, ${n} MB, cut`, async ({ live, run, cookie, o }) => {
    await fill(run, live, n); await run(live.drop("a", [{ event: n }]));
    const { s, st } = raw(o, kind, cookie); s.pause();
    await run(live.until((c: any) => c[0] && c[0].account === "a" && !c[0].open)); await Bun.sleep(1500);
    const paused = { ...st }; const sent = (await run(live.connections))[0].sent.reduce((a: number, b: any) => a + b.length, 0);
    s.resume(); for (let i = 0; i < 100 && !st.close; i++) await Bun.sleep(50);
    return { paused, sent, after: st };
  });
  await scene(`${kind}: client gone during cut wait`, async ({ live, run, cookie, o }) => {
    await fill(run, live, 20); await run(live.drop("a", [{ event: 20 }]));
    const { s } = raw(o, kind, cookie); s.pause();
    await run(live.until((c: any) => c[0]?.account === "a" && !c[0].open)); await Bun.sleep(200); s.resetAndDestroy(); await Bun.sleep(300);
    const again = kind === "events" ? await openEvents(o, "/api/events", { cookie }) : await openFrames(o, "/api/socket", { cookie });
    return { again: again.status };
  });
  await scene(`${kind}: client gone before the cut`, async ({ live, run, cookie, o }) => {
    await run(live.drop("a", [{ event: 1 }]));
    const { s } = raw(o, kind, cookie); await run(live.until((c: any) => c[0]?.account === "a")); s.resetAndDestroy(); await run(live.append("a")); await Bun.sleep(200);
    return (await run(live.connections)).map((c: any) => [c.open, c.sent.length]);
  });
  await scene(`${kind}: stop while the cut waits, then start`, async ({ site, live, run, cookie, o }) => {
    await fill(run, live, 20); await run(live.drop("a", [{ event: 20 }]));
    const { s, st } = raw(o, kind, cookie); s.pause();
    await run(live.until((c: any) => c[0]?.account === "a" && !c[0].open)); await Bun.sleep(200);
    const t = performance.now(); const stopped = await within(run(site.stop).then(() => "stopped"), 10000); const ms = Math.round(performance.now() - t);
    s.resume(); await Bun.sleep(300);
    await run(site.start); await run(live.append("a")); const c = kind === "events" ? await openEvents(o, "/api/events", { cookie }) : await openFrames(o, "/api/socket", { cookie });
    return { stopped, ms, st, again: c.status };
  });
}
for (const [name, bytes, place] of [["empty raw then cut 0", 0, { event: 1, bytes: 0 }], ["6 MB raw then cut 0", 6e6, { event: 1, bytes: 0 }], ["6 MB raw then cut 10", 6e6, { event: 1, bytes: 10 }]] as const) await scene(`events: ${name}`, async ({ live, run, cookie, o }) => {
  await run(live.drop("a", [place])); const c = await openEvents(o, "/api/events", { cookie });
  await run(live.sendRaw("a", new Uint8Array(bytes).fill(120))); await run(live.append("a"));
  const e: any = await within(c.ended, 6000); return e === "TIMEOUT" ? e : { bytes: e.body.length, finished: e.finished };
});
await scene("events: fetch client with keep-alive, 6 MB cut", async ({ live, run, cookie, o }) => {
  await fill(run, live, 6); await run(live.drop("a", [{ event: 6 }]));
  const r = await fetch(`${o}/api/events?after=0`, { headers: { cookie } }); let n = 0; let err = "";
  try { for await (const c of r.body as any) n += c.length; } catch (e: any) { err = e.code ?? String(e); }
  return { n, err, sent: (await run(live.connections))[0].sent.reduce((a: number, b: any) => a + b.length, 0) };
});
process.exit(0);
