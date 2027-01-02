import dns from "node:dns/promises";

const look = async (name: string) => {
  const start = performance.now();
  const end = await dns.lookup(name, { all: true }).then(() => "answered", (error: Error & { code?: string }) => error.code ?? error.message);
  return { name, end, millis: Math.round(performance.now() - start) };
};
console.log(JSON.stringify({ free: await look("example.edu") }));
const held = ["silent-a.probe.example", "silent-b.probe.example", "silent-c.probe.example"].map(async (name) => console.log(JSON.stringify(await look(name))));
await Bun.sleep(200);
console.log(JSON.stringify({ "beside 3 that hang": await look("example.com") }));
await Promise.race([Promise.all(held), Bun.sleep(130_000)]);
console.log(JSON.stringify({ over: Math.round(performance.now()) }));
process.exit(0);
