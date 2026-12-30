import fs from "node:fs";
import { placeOf } from "./peers.ts";
import { type Lookup, type Reach, reachOf } from "./reach.ts";

const dir = process.argv.at(-1) ?? "";
const read = (name: string) => fs.readFileSync(`${dir}/${name}`, "utf8");
const ca = read("ca.pem");
const seen: string[] = [];
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", tls: { key: read("one.key"), cert: read("one.pem") }, fetch: (request) => (seen.push(`${request.method} ${request.headers.get("host")?.split(":")[0]}`), new Response("ok")) });
const call = async (reach: Reach, address: string, method = "GET") => {
  const url = new URL(address);
  const { href, serverName } = await reach(url);
  return (await fetch(href, { method, headers: { host: url.host }, redirect: "manual", tls: { ca, ...(serverName === undefined ? {} : { serverName }) } } as RequestInit)).text();
};
const at = (name: string) => `https://${name}.probe.example:${server.port}`;
const near = (name: string, lookup: Lookup) => reachOf({ site: { address: at(name), isNear: true }, lookup });
const report = async (name: string, use: () => Promise<unknown>) => {
  const start = performance.now();
  const result = await use().catch((error: Error & { code?: string }) => `${error.name}: ${error.code ?? "refused"}`);
  console.log(JSON.stringify({ name, result, millis: Math.round(performance.now() - start), seen: seen.splice(0) }));
};
console.log(JSON.stringify({ bun: Bun.version, platform: process.platform, compiled: !process.execPath.includes("bun") }));
await report("confirmed near site, the right name", () => call(near("one", async () => ["127.0.0.1"]), at("one")));
await report("confirmed near site, a name the certificate lacks", () => call(near("two", async () => ["127.0.0.1"]), at("two")));
await report("the same address without the confirmation", () => call(reachOf({ lookup: async () => ["127.0.0.1"] }), at("one"), "POST"));
await report("a dead address first, one POST", () => call(near("one", async () => ["10.255.255.1", "127.0.0.1"]), at("one"), "POST"));
await report("the resolver of the system, localhost", () => call(reachOf(), `https://localhost:${server.port}`));
await report("a changing answer", async () => { let asked = 0; const own = reachOf({ lookup: async () => [(asked += 1) === 1 ? "93.184.216.34" : "127.0.0.1"] }); return [(await own(new URL(at("one")))).href.split(":")[1], await own(new URL(at("one"))).then(() => "reached", () => "refused"), asked]; });
await report("a lookup that never answers, 1 s signal", () => reachOf({ lookup: () => new Promise(() => undefined) })(new URL(at("one")), AbortSignal.timeout(1000)));
console.log(JSON.stringify({ places: Object.fromEntries(["10.0.0.1", "93.184.216.34", "0.0.0.0", "198.18.0.7", "::ffff:10.0.0.1", "64:ff9b::a00:1", "64:ff9b::5db8:d822", "2002:a00:1::1", "2606:4700::1", "fd00::1", "fe80::1", "fe80::1%1", "::7f00:1", "nonsense"].map((address) => [address, placeOf(address)])) }));
process.exit(0);
