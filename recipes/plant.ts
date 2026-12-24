import { readFile, writeFile } from "node:fs/promises";

export type Edit = readonly [file: string, from: string, to: string];
export type Fault = { readonly name: string; readonly edits: ReadonlyArray<Edit>; readonly tests: ReadonlyArray<string> };

const run = async (tests: ReadonlyArray<string>) => {
  const child = Bun.spawn(["bun", "test", "--timeout", "60000", ...tests], { stdout: "pipe", stderr: "pipe" });
  const text = (await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()])).join("\n");
  if ((await child.exited) === 0) return [];
  if (process.env["DETAIL"] !== undefined) console.log(text.split("\n").filter((line) => !line.startsWith("(pass)")).slice(0, 400).join("\n"));
  const failed = [...new Set(text.split("\n").filter((line) => line.startsWith("(fail)")))].map((line) => line.slice(0, 220));
  return failed.length > 0 ? failed : [text.slice(-600)];
};

export const planted = async (faults: ReadonlyArray<Fault>) => {
  const [shard, shards] = [Number(process.env["SHARD"] ?? 0), Number(process.env["SHARDS"] ?? 1)];
  const own = faults.filter(({ name }) => new RegExp(process.env["ONLY"] ?? "").test(name)).filter((_, at) => at % shards === shard);
  process.env["DETAIL"] = "1";
  const baseline = await run([...new Set(own.flatMap(({ tests }) => tests))]);
  delete process.env["DETAIL"];
  if (baseline.length > 0) {
    console.log(`BASELINE RED\n${baseline.join("\n")}`);
    process.exit(1);
  }
  let missed = 0;
  for (const { name, edits, tests } of own) {
    const before = new Map<string, string>();
    let fits = true;
    for (const [file, from, to] of edits) {
      const text = await readFile(file, "utf8");
      if (!before.has(file)) before.set(file, text);
      if (text.split(from).length !== 2) fits = false;
      else await writeFile(file, text.replace(from, () => to));
    }
    const failed = fits ? await run(tests) : [];
    for (const [file, text] of before) await writeFile(file, text);
    if (failed.length === 0) missed += 1;
    console.log(`${!fits ? "NOT PLANTED" : failed.length === 0 ? "GREEN" : "RED"} ${name}\n${failed.slice(0, 6).map((line) => `    ${line}`).join("\n")}`);
  }
  console.log(`${own.length - missed} of ${own.length} faults turned a test red.`);
  process.exit(missed === 0 ? 0 : 1);
};
