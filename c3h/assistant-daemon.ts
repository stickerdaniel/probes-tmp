import { Effect } from "effect";
import { dataDirectory, endpoint } from "../src/endpoint.ts";
import { chromeEnrolment, enrolled, platformAt, runDaemon, seedAccounts, sourceWith } from "./platform-engine.ts";

const accounts = ["a", "b"];

const data = await Effect.runPromise(dataDirectory);
await seedAccounts(data, accounts);
const { enrolment } = chromeEnrolment(data, sourceWith(accounts.map((account) => enrolled(account))));
const daemon = runDaemon(platformAt(data).place, await Effect.runPromise(endpoint), undefined, enrolment);
await Promise.race([daemon.announced, daemon.exit.then((exit) => Promise.reject(new Error(`The daemon ended before it listened: ${JSON.stringify(exit)} ${daemon.logs.join(" | ")}`)))]);
console.log("ready");
for await (const _ of process.stdin) continue;
await daemon.stop();
console.log(daemon.logs.join("\n"));
process.exit(0);
