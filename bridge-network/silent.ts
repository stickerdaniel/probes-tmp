import dns from "node:dns/promises";
import fs from "node:fs/promises";

const names = ["example.com", "example.org", "example.net", "iana.org", "icann.org"];
const timed = async (call: () => Promise<unknown>) => {
  const start = performance.now();
  const result = await Promise.race([call(), Bun.sleep(6000).then(() => "nothing after 6 s")]).then((value) => (typeof value === "string" ? value : "answered"), (error: Error & { code?: string }) => error.code ?? error.message);
  return `${result}, ${Math.round(performance.now() - start)} ms`;
};
console.log(JSON.stringify({ bun: Bun.version, platform: process.platform, free: await timed(() => dns.lookup("example.edu", { all: true })) }));
const held: Promise<unknown>[] = [];
for (const [index, count] of [1, 2, 4, 16, 64].entries()) {
  while (held.length < count) held.push(dns.lookup(`silent-${held.length}.probe.example`, { all: true }).catch(() => undefined));
  await Bun.sleep(100);
  console.log(JSON.stringify({ hanging: count, "another name": await timed(() => dns.lookup(names[index] ?? "", { all: true })), "a file": await timed(() => fs.readFile(import.meta.path).catch(() => fs.readdir("."))) }));
}
console.log(JSON.stringify({ "one silent name alone": await Promise.race([(async () => { const start = performance.now(); const end = await dns.lookup("silent-last.probe.example", { all: true }).then(() => "answered", (error: Error & { code?: string }) => error.code); return `${end}, ${Math.round(performance.now() - start)} ms`; })(), Bun.sleep(40_000).then(() => "nothing after 40 s")]) }));
process.exit(0);
