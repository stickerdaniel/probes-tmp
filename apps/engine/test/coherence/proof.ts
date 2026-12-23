import { Schema } from "effect";
import { ordinaryChrome } from "./tabs.ts";
import { startSite, startWire } from "./servers.ts";
import { toolsIn } from "./tools.ts";
import { firstLoad, Wire } from "./wire.ts";

const tools = toolsIn(process.env["COHERENCE_TOOLS"] ?? "");
const site = startSite();
const wire = await startWire(tools.trackme, site.origin);
let [missing, again] = [0, 0];
const count = 42;
for (let load = 1; load <= count; load += 1) {
  try {
    const { repeated } = await firstLoad(async () => ({ wire: Schema.decodeUnknownSync(Wire)((await ordinaryChrome({ layer: "L1", origin: wire.origin, open: site.open, arguments: wire.trust })).report) }));
    again += repeated.length;
  } catch (error) {
    missing += 1;
    console.log(`PROOF load ${load}: ${String(error).slice(0, 160)}`);
  }
}
console.log(`PROOF ${count} loads, ${missing} without a report, ${again} taken again`);
await wire.stop();
await site.stop();
process.exit(0);
