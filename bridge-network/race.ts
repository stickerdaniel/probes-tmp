import dns from "node:dns/promises";
import net from "node:net";
const taken: string[] = [];
const live = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (request) => (taken.push(`${request.method} ${await request.text()}`), new Response("live")) });
const { port } = live;
const timed = async (name: string, call: () => Promise<unknown>) => {
  const start = performance.now();
  const result = await call().catch((error: Error & { code?: string }) => `${error.name} | ${error.code ?? ""} | ${error.message}`.slice(0, 140));
  console.log(JSON.stringify({ name, result, millis: Math.round(performance.now() - start) }));
};
const first = async (addresses: readonly string[]) => {
  const held: net.Socket[] = [];
  const tries = addresses.map(async (host, index) => {
    await Bun.sleep(index * 250);
    return new Promise<string>((resolve, reject) => {
      const socket = net.connect({ host, port: Number(port) }, () => resolve(host));
      held.push(socket.on("error", reject));
    });
  });
  try { return await Promise.any(tries); } finally { for (const socket of held) socket.destroy(); }
};
const refused = net.createServer();
await new Promise<void>((resolve) => refused.listen(0, "127.0.0.1", resolve));
const closed = (refused.address() as net.AddressInfo).port;
await new Promise((resolve) => refused.close(resolve));
console.log(JSON.stringify({ bun: Bun.version, platform: process.platform }));
await Promise.all([
  timed("race, 10.255.255.1 and 127.0.0.1, then a POST", async () => { const winner = await first(["10.255.255.1", "127.0.0.1"]); await fetch(`http://${winner}:${port}/`, { method: "POST", body: "once" }); return { winner, taken }; }),
  timed("fetch, refused port", async () => (await fetch(`http://127.0.0.1:${closed}/`, { method: "POST", body: "x" })).status),
  timed("fetch, no answer, 8 s signal", async () => (await fetch("http://10.255.255.1:81/", { signal: AbortSignal.timeout(8000) })).status),
  timed("lookup of an absent name", () => dns.lookup("absent.probe.invalid", { all: true })),
  timed("lookup of localhost", () => dns.lookup("localhost", { all: true })),
  timed("lookup of a literal", () => dns.lookup("::ffff:10.0.0.1", { all: true })),
]);
process.exit(0);
