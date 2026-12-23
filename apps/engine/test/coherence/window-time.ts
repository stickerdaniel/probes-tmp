import { Effect } from "effect";
import { signInWindow } from "./tabs.ts";
import { startSite } from "./servers.ts";

const site = startSite();
const begun = Date.now();
const at = () => `${String(Date.now() - begun).padStart(6)} ms`;
const open = (silent?: boolean) => {
  const visit = site.open(silent);
  return { ...visit, release: () => (console.log(`WINDOW ${at()} released`), visit.release()), deliver: (report: unknown) => (console.log(`WINDOW ${at()} reported`), visit.deliver(report)) };
};
for (let round = 0; round < 2; round += 1) {
  await signInWindow(
    { layer: "L2", origin: site.origin, open: () => { const v = open(); void v.report.then(() => console.log(`WINDOW ${at()} report seen`)); return v; }, arguments: [] },
    {
      call: (chrome) => (method, params, sessionId, within) => {
        const started = Date.now();
        console.log(`WINDOW ${at()} > ${method} ${JSON.stringify(params ?? {}).slice(0, 110)}`);
        return Effect.onExit(chrome.call(method, params, sessionId, within), (exit) => Effect.sync(() => console.log(`WINDOW ${at()} < ${method} ${Date.now() - started} ms ${exit._tag}${exit._tag === "Failure" ? ` ${String(exit.cause).slice(0, 160)}` : ` ${JSON.stringify(exit.value).slice(0, 200)}`}`)));
      },
    },
  );
  console.log(`WINDOW ${at()} round ${round} done`);
}
await site.stop();
process.exit(0);
