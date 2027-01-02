import dns from "node:dns/promises";
import { readFile } from "node:fs/promises";

const answerOf = async (work: () => Promise<unknown>, limit = 11_000) => {
  const start = performance.now();
  const end = await Promise.race([work().then(() => "answered", (error: { code?: string }) => error.code ?? "failed"), Bun.sleep(limit).then(() => "nothing")]);
  return `${end}, ${Math.round(performance.now() - start)} ms`;
};
const [mode = "", count = "0", tag = ""] = process.argv.slice(2);
if (mode === "one") {
  console.log(JSON.stringify({ beside: Number(count), "another process": await answerOf(() => dns.lookup("one.one.one.one", { all: true })) }));
  process.exit(0);
}
for (let index = 0; index < Number(count); index += 1) void dns.lookup(`silent-${tag}-${index}.probe.example`, { all: true }).catch(() => undefined);
await Bun.sleep(300);
const other = Bun.spawn([process.execPath, "one", count], { stdout: "inherit" });
const [name, file] = await Promise.all([answerOf(() => dns.lookup("dns.google", { all: true })), answerOf(() => readFile(process.execPath))]);
await other.exited;
console.log(JSON.stringify({ hanging: Number(count), "another name": name, "a file": file }));
process.exit(0);
