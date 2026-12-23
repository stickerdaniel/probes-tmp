import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { ordinaryChrome } from "./tabs.ts";
import { startSite, startWire } from "./servers.ts";
import { toolsIn } from "./tools.ts";

const tools = toolsIn(process.env["COHERENCE_TOOLS"] ?? "");
const asked: Array<string> = [];
const serve = Bun.serve;
let started = Date.now();
Object.assign(Bun, {
  serve: (options: { routes?: Record<string, unknown> }) => {
    const routes = Object.fromEntries(
      Object.entries(options.routes ?? {}).map(([path, handler]) => [path, typeof handler === "function" ? (request: Request, server: unknown) => (asked.push(`${Date.now() - started}:${path}`), handler(request, server)) : handler]),
    );
    return Reflect.apply(serve, Bun, [{ ...options, routes }]);
  },
});
const site = startSite();
const wire = await startWire(tools.trackme, site.origin);
mkdirSync("/tmp/shots", { recursive: true });
const shown = () => {
  for (const line of spawnSync("ps", ["-eo", "pid,etimes,args"], { encoding: "utf8" }).stdout.split("\n")) if (/Xvfb|openbox|chrome.*user-data-dir(?!.*--type)/.test(line)) console.log(`STRESS ps ${line.slice(0, 260)}`);
  const auth = /Xvfb.*-auth (\S+)/.exec(spawnSync("ps", ["-eo", "args"], { encoding: "utf8" }).stdout)?.[1];
  for (const number of ["0", "1", "2"]) spawnSync("import", ["-window", "root", "-display", `:${number}`, `/tmp/shots/${Date.now()}-${number}.png`], { env: { ...process.env, XAUTHORITY: auth ?? "" }, timeout: 5000 });
};
const until = Date.now() + 4 * 60_000;
let [count, failed] = [0, 0];
while (Date.now() < until && failed < 3) {
  for (const layer of ["L1"] as const) {
    asked.length = 0;
    started = Date.now();
    count += 1;
    const late = setTimeout(() => undefined, 1);
    try {
      await ordinaryChrome({ layer, origin: layer === "L1" ? wire.origin : site.origin, open: site.open, arguments: [...wire.trust, `--log-net-log=/tmp/shots/net-${count}.json`] });
      rmSync(`/tmp/shots/net-${count}.json`, { force: true });
    } catch (error) {
      failed += 1;
      console.log(`STRESS ${count} ${layer} ${String(error).slice(0, 200)} asked ${asked.join(" ")}`);
    }
    clearTimeout(late);
  }
}
console.log(`STRESS done ${count} reads, ${failed} failed`);
await wire.stop();
await site.stop();
process.exit(0);
