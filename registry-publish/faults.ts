import { readFile, writeFile } from "node:fs/promises";

const file = "release/registry/candidate.ts";
const faults: readonly (readonly [string, string, string])[] = [
  ["a new recipe is checked by its format alone", "readState(state, checkRecipe)", "readState(state, readable)"],
  ["the last reviewed recipe is checked like a new one", "readState(previous, readable)", "readState(previous, checkRecipe)"],
  ["a served recipe is checked by its format alone", "const recipe = checkRecipe(files);", "const recipe = readable(files);"],
  ["the served digest itself does not count", "[...new Set([signInDigest(recipe), ...entry.sameId])]", "[...new Set(entry.sameId)]"],
  ["the listed digests do not count", "[...new Set([signInDigest(recipe), ...entry.sameId])]", "[signInDigest(recipe)]"],
  ["the current request counts as waiting", "new Set([signInDigest(after.recipe), ...after.entry.sameId])", "new Set(after.entry.sameId)"],
  ["a blank reason passes", "Schema.isPattern(/\\S/u)", "Schema.isPattern(/./u)"],
  ["a missing reviewed folder passes", "if (!(await stat(previousDirectory)).isDirectory())", "if (stat === undefined)"],
  ["an unreadable served file stays out of the summary", "\\nThe host serves a file that no device can read. The version order was not compared with it.\\n", ""],
  ["the source is undefined", "source.source.repository", "Reflect.get(source, \"repository\")"],
];
const text = await readFile(file, "utf8");
let green = 0;
for (const [name, from, to] of faults) {
  if (text.split(from).length !== 2) throw new Error(`${name}: the text is not there once.`);
  await writeFile(file, text.replace(from, () => to));
  const child = Bun.spawn(["bun", "test", "--timeout", "60000", "release/registry/candidate.test.ts", "release/registry/approval.test.ts"], { stdout: "ignore", stderr: "pipe" });
  const output = await child.stderr.text();
  const red = [...new Set([...output.matchAll(/\(fail\) (.+?) \[/gu)].map(([, title]) => title))];
  if ((await child.exited) === 0) green += 1;
  console.log(`${red.length === 0 ? "GREEN" : "red"} | ${name} | ${red.join("; ")}`);
}
await writeFile(file, text);
process.exitCode = green === 0 ? 0 : 1;
