import { cases, page } from "../pages/cases.ts";
import { S } from "../pages/compare.ts";
import { decode, green, load, red, start } from "../pages/lib.ts";

const tree = process.env.TREE!;
const authoring = `${tree}/packages/browser/authoring`;
const { Effect } = await import(Bun.resolveSync("effect", `${tree}/packages/browser`));
const { establish, memoryCustodian } = await import(`${tree}/packages/core/redact.ts`);
const { makeRedacted, structureOf } = await import(`${authoring}/snapshot.ts`);
const { makeMarks } = await import(`${authoring}/marks.ts`);
const { areasOver, readingOf } = await import(`${authoring}/areas.ts`);
const { snapshotAsked } = await import(`${authoring}/drawn.ts`);
const { maskedPicture } = await import(`${authoring}/pixels.ts`);
const { bind, worldOf } = await import(`${authoring}/binding.ts`);
const { Option } = await import(Bun.resolveSync("effect", `${tree}/packages/browser`));
const { pageOf } = await import(`${authoring}/page.ts`);
const { clipOf } = await import(`${authoring}/view.ts`);

const [scale = "2", part = "0/1", only = ""] = process.argv.slice(2);
const [share = 0, shares = 1] = part.split("/").map(Number);
const names = Object.keys(cases).filter((name, index) => (only === "" ? index % shares === share : only.split(",").includes(name)));

const custodian = memoryCustodian("account", [{ value: S, identified: true }]);
const { page: structure } = await Effect.runPromise(makeRedacted({ required: ["account"], custodians: Effect.succeed([custodian]), marks: makeMarks("s") }));
const compared = { comparison: await Effect.runPromise(establish(["account"], [custodian])), page: structure };

const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (asked) => {
    const { pathname } = new URL(asked.url);
    if (pathname === "/frame") return new Response(`<b style="color:red">${S}</b>`, { headers: { "content-type": "text/html" } });
    const found = cases[pathname.slice(1)];
    return new Response(found ? page(found.html, server.port!) : "none", { status: found ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8" } });
  },
});
const chrome = await start([`--force-device-scale-factor=${scale}`]);
const tab = await chrome.tab();
const call = (method: string, params: object = {}, session?: string) => Effect.flatMap(Effect.promise(() => chrome.raw(method, params, session)), (answer: any) => (answer.error ? Effect.fail(answer.error) : Effect.succeed(answer)));
const generation = { directory: "probe", call };
const namesWith = (copied: (text: string) => unknown) => Effect.runPromise(Effect.scoped(Effect.gen(function* (): any {
  const bound: any = yield* bind({ generation, current: Effect.succeed(Option.some(generation)), target: tab.targetId, origin: `http://main.example.test:${server.port}` });
  return ((yield* structureOf(yield* worldOf(bound), copied)) as any).elements.map(({ role, name = "" }: any) => `${role} ${name}`);
})) as any) as Promise<string[]>;
const count: Record<string, number> = {};
const line = (name: string, verdict: string, rest = "") => {
  const kind = verdict.split(" ")[0]!;
  count[kind] = (count[kind] ?? 0) + 1;
  console.log(`${cases[name]!.group.padEnd(8)} ${name.padEnd(20)} ${verdict} ${rest}`);
};
console.log(`# product code, factor ${scale}, part ${part}, ${chrome.version}, load ${await load()}, dpr ${await tab.ev("devicePixelRatio")}`);
for (const name of names) {
  const { after } = cases[name]!;
  await tab.go(`http://main.example.test:${server.port}/${name}`);
  if (after) { await tab.ev(`(()=>{${after}})()`); await Bun.sleep(200); }
  const plain = await namesWith((text) => Effect.succeed(text)), copies = await namesWith(structure);
  const masked = plain.filter((text, index) => text !== copies[index]);
  const look = async () => {
    const answers = { metrics: await tab.call("Page.getLayoutMetrics"), snapshot: await tab.call("DOMSnapshot.captureSnapshot", snapshotAsked) };
    return Effect.runPromise(Effect.result(Effect.scoped(Effect.gen(function* (): any {
      const bound: any = yield* bind({ generation, current: Effect.succeed(Option.some(generation)), target: tab.targetId, origin: `http://main.example.test:${server.port}` });
      return yield* readingOf(answers, compared, yield* pageOf(bound));
    })) as any));
  };
  const first: any = await look();
  if (first._tag === "Failure") { line(name, `refused ${first.failure.reason ?? first.failure._tag}`); continue; }
  const shot = await tab.call("Page.captureScreenshot", { format: "png", clip: clipOf(first.success.view) });
  if (shot.error) { line(name, `error ${JSON.stringify(shot.error)}`); continue; }
  const second: any = await look();
  const areas = second._tag === "Failure" ? undefined : areasOver(first.success, second.success);
  if (areas === undefined) { line(name, "refused moved"); continue; }
  const before = red(decode(shot.data));
  const made: any = await Effect.runPromise(Effect.result(maskedPicture(shot.data, first.success.view, areas)));
  if (made._tag === "Failure") { line(name, `refused ${made.failure.reason ?? made.failure._tag}`); continue; }
  const picture = decode(Buffer.from(made.success.png).toString("base64"));
  const left = red(picture);
  if (process.env.SAVE) await Bun.write(`${process.env.SAVE}/${name}-${scale}.png`, made.success.png);
  line(name, left > 0 ? `OPEN ${left} of ${before}` : before === 0 ? "nothing drawn" : "masked", `${picture.w}x${picture.h} areas ${areas.length} structure masks ${masked.length}${left > 0 ? ` of [${plain.map((text) => text.slice(0, 40)).join(" | ")}]` : ""}${green(picture) > 0 ? "" : " control hidden"}`);
}
console.log("total", JSON.stringify(count), "of", names.length, "load", await load());
chrome.stop();
server.stop(true);
process.exit(0);
