import { mkdirSync, readFileSync } from "node:fs";
import { ordinaryChrome } from "./tabs.ts";
import { startSite, startWire } from "./servers.ts";
import { toolsIn } from "./tools.ts";

const tools = toolsIn(process.env["COHERENCE_TOOLS"] ?? "");
const site = startSite();
const wire = await startWire(tools.trackme, site.origin);
mkdirSync("/tmp/shots", { recursive: true });
for (let start = 0; start < 10; start += 1) {
  const file = `/tmp/shots/net-${start}.json`;
  const spawned = Date.now();
  let loaded = 0;
  const open = () => {
    const visit = site.open();
    return { ...visit, report: visit.report.then(async (value) => ((loaded = Date.now() - spawned), await Bun.sleep(14_000), value)) };
  };
  const outcome = await ordinaryChrome({ layer: "L1", origin: wire.origin, open, arguments: [...wire.trust, `--log-net-log=${file}`] }).then(() => "reported", (error) => String(error).slice(0, 80));
  const text = readFileSync(file, "utf8");
  const log = (() => { try { return JSON.parse(text); } catch { return JSON.parse(`${text.trimEnd().replace(/,$/, "")}]}`); } })();
  const names = new Map(Object.entries(log.constants.logEventTypes).map(([name, id]) => [id, name]));
  const offset = Number(log.constants.timeTickOffset);
  const times = (pick: (name: string, event: { params?: { net_error?: number } }) => boolean) => [...new Set(log.events.filter((event: { type: number; params?: object }) => pick(String(names.get(event.type)), event)).map((event: { time: string }) => Math.round((Number(event.time) + offset - spawned) / 5) * 5))];
  const last = Math.round(Number(log.events.at(-1).time) + offset - spawned);
  console.log(`VERIFIER ${process.platform} ${start} ${outcome} loaded ${loaded} created ${times((name) => name === "CERT_VERIFY_PROC_CREATED").join(",")} closed ${times((_, event) => event.params?.net_error === -716 || JSON.stringify(event).includes("CERT_VERIFIER_CHANGED")).join(",")} network ${times((name, event) => event.params?.net_error === -21 || name === "NETWORK_CHANGED").join(",")} last ${last}`);
}
await wire.stop();
await site.stop();
process.exit(0);
