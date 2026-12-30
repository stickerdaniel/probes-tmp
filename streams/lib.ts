export const root = process.env.SITE_ROOT;
const dir = `${root}/fixtures/site`;
export const { Effect } = await import(Bun.resolveSync("effect", dir));
export const { startSite, signIn } = await import(`${dir}/harness.ts`);
export const { openEvents, openFrames } = await import(`${dir}/live-client.ts`);
export const { botTokens } = await import(`${dir}/site.ts`);
process.on("uncaughtException", (e) => console.log("UNCAUGHT", e));
process.on("unhandledRejection", (e) => console.log("UNHANDLED", e));
export const ids = (t: string) => [...t.matchAll(/^id: (\d+)$/gmu)].map((m) => Number(m[1]));
export const within = (p: Promise<any>, ms = 8000) => Promise.race([p, Bun.sleep(ms).then(() => "TIMEOUT")]);
export const gw = async (origin: string) => {
  const c = await openFrames(origin, "/gateway");
  const say = (op: number, d: unknown) => c.send(1, JSON.stringify({ op, d }));
  const seen = () => c.frames().map((f: any) => (f.opcode === 8 ? `close ${f.payload.readUInt16BE(0)}` : f.whole ? (({ op, s, t, d }) => `${op}/${s}/${t ?? ""}${t === "FEED_EVENT" ? "#" + d.number : op === 9 ? d : ""}`)(JSON.parse(f.payload.toString())) : `PART ${f.payload}`));
  return { ...c, say, seen };
};
export const identify = (account = "a") => ({ token: botTokens[account], intents: 0, properties: {} });
