import { readFile, writeFile } from "node:fs/promises";

type Fault = { readonly name: string; readonly file: string; readonly from: string; readonly to: string };

const lease = "apps/engine/src/lease.ts";
const calls = "apps/engine/src/running-calls.ts";

const faults: ReadonlyArray<Fault> = [
  { name: "a new calls are not shut out", file: lease, from: "const over = leaving.begun(account);", to: "const over = Effect.void;" },
  { name: "b the wait counts requests", file: lease, from: "chrome.calls.left(within)", to: "Effect.andThen(chrome.prepared, chrome.idle)" },
  { name: "c a prepared write does not hold", file: calls, from: "until(() => [...calls].every(({ sends }) => !sends))", to: "Effect.void" },
  { name: "d a late preparation passes", file: calls, from: "if (late && !call.sends) return Effect.fail(refused);", to: "" },
  { name: "e an end elsewhere does not count", file: calls, from: "over: changing(() => (over = true)),", to: "over: changing(() => {})," },
  { name: "f no limit", file: calls, from: "Effect.timeoutOption(until(() => calls.size === 0), within)", to: "until(() => calls.size === 0)" },
  { name: "g a second renewal ends twice", file: lease, from: "const old = leaving.has(account) ? undefined : chromes.get(account);", to: "const old = chromes.get(account);" },
  { name: "h the question who is signed in does not count", file: lease, from: "Effect.mapError(countedOn(account, openChromeOf(account)), () => unavailable),\n            ({ chrome }) => {", to: "Effect.mapError(Effect.flatMap(Clock.currentTimeMillis, openChromeOf(account)), () => unavailable),\n            (chrome) => {" },
  { name: "j each wait has its own 75 seconds", file: calls, from: "since + nextWithin - now", to: "nextWithin" },
  { name: "k a call after the change gets the failed start of the old Chrome", file: lease, from: "          if (leaving.has(account)) return next;\n          const known", to: "          const known" },
  { name: "i the change runs after the marks", file: lease, from: "            change();\n            const olds", to: "            const olds" },
];

const run = async () => {
  const browser = ["xvfb-run", "-a", "-s", "-screen 0 1280x1024x24 -noreset", "bash", "-c", `openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "an account that rests or leaves"`];
  const failed: string[] = [];
  for (const command of [["bun", "test", "--timeout", "60000", "apps/engine/src/running-calls.test.ts"], browser]) {
    const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
    const text = (await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()])).join("\n");
    if ((await child.exited) !== 0) failed.push(...text.split("\n").filter((line) => line.startsWith("(fail)")).map((line) => line.slice(0, 160)), ...(text.includes("(fail)") ? [] : [text.slice(-400)]));
  }
  return failed;
};

const baseline = await run();
if (baseline.length > 0) {
  console.log(`BASELINE RED\n${baseline.join("\n")}`);
  process.exit(1);
}
let missed = 0;
const [shard, shards] = [Number(process.env["SHARD"] ?? 0), Number(process.env["SHARDS"] ?? 1)];
for (const { name, file, from, to } of faults.filter((_, at) => at % shards === shard)) {
  const text = await readFile(file, "utf8");
  if (text.split(from).length !== 2) {
    console.log(`NOT PLANTED ${name}`);
    missed += 1;
    continue;
  }
  const planted = name.startsWith("i ") ? text.replace(from, to).replace("            return Effect.asVoid(Effect.all(olds));", "            change();\n            return Effect.asVoid(Effect.all(olds));") : text.replace(from, to);
  await writeFile(file, planted);
  const failed = await run();
  await writeFile(file, text);
  if (failed.length === 0) missed += 1;
  console.log(`${failed.length === 0 ? "GREEN" : "RED"} ${name}\n${failed.map((line) => `    ${line}`).join("\n")}`);
}
process.exit(missed === 0 ? 0 : 1);
