import fs from "node:fs";
const P = "apps/engine/src/profiles.ts", C = "apps/engine/src/clients/configurator.ts", D = "apps/engine/src/clients/document.ts", F = "apps/engine/src/clients/files.ts", A = "apps/engine/src/actions.ts";
const faults: [string, string, string, string][] = [
  ["no fault", P, "", ""],
  ["the wait no longer looks", P, "              yield* still;\n", ""],
  ["the opening no longer looks", P, "Effect.andThen(still, opening)", "opening"],
  ["the opening takes no permit", P, "const ready = oneEnding.withPermit(Effect.andThen(still, opening));", "const ready = Effect.andThen(still, opening);"],
  ["an end does not count the others", P, "counted([program, ...others], given)", "counted([program], given)"],
  ["an end counts no profile", P, "counted([program, ...others], given)", "counted([program, ...others], [])"],
  ["an end counts no program", P, "counted([program, ...others], given)", "counted([], given)"],
  ["given without named", P, "connectedTo(state, program), named === undefined ? [] : [named]);\n          return", "connectedTo(state, program));\n          return"],
  ["given without connectedTo", P, "unionOf(ended.profiles, connectedTo(state, program), named", "unionOf(ended.profiles, named"],
  ["a refused end counts", P, "if (ended.others.length > 0 && !withOthers) return Effect.fail(new ProfileShared({ others: ended.others }));", "if (ended.others.length > 0 && !withOthers) { ends.set(`program ${program}`, (ends.get(`program ${program}`) ?? 0) + 1); for (const each of ended.profiles) ends.set(`profile ${each}`, (ends.get(`profile ${each}`) ?? 0) + 1); return Effect.fail(new ProfileShared({ others: ended.others })); }"],
  ["the request is noted in the queue", A, "      const trial = yield* trying(id, programOf(client));\n", ""],
  ["nothing before the own test", C, "Effect.andThen(ready, Effect.andThen(tested(launch), ready))", "Effect.andThen(tested(launch), ready)"],
  ["no second look after the own test", C, "Effect.andThen(ready, Effect.andThen(tested(launch), ready))", "Effect.andThen(ready, tested(launch))"],
  ["always looks at the end", C, "(wroteNothing(result) ? (request.ready ?? Effect.void) : Effect.void)", "(request.ready ?? Effect.void)"],
  ["never looks at the end", C, "(wroteNothing(result) ? (request.ready ?? Effect.void) : Effect.void)", "Effect.void"],
  ["wroteNothing forgets changed", C, ' && !("changed" in result)', ""],
  ["wroteNothing forgets unresolved", C, ' && result.state !== "unresolved" && !(', ' && !('],
  ["plain is not looked at before the write", C, "if (fingerprintIn(after) !== fingerprintIn(first) || !isPlain(after))", "if (fingerprintIn(after) !== fingerprintIn(first))"],
  ["plain is not looked at for the vendor", C, "writer === undefined || !isPlain(seen) || ", "writer === undefined || "],
  ["rights are not looked at for the vendor", C, "|| !(yield* mayWrite(destination)) ", ""],
  ["rights are not looked at for the whole file", C, "(yield* mayWrite(target.path)) && ", ""],
  ["rights of the folder", F, "for (const place of [real, path.dirname(real)])", "for (const place of [real])"],
  ["rights of the file", F, "for (const place of [real, path.dirname(real)])", "for (const place of [path.dirname(real)])"],
  ["undo takes a registered entry with more", C, "!isBare(client, seen.entry) ? undefined", "!(registered || isBare(client, seen.entry)) ? undefined"],
  ["undo takes only the present command", C, "!isBare(client, seen.entry) ? undefined", "!isWritten(client, seen.entry) ? undefined"],
  ["top key", D, "lines.some((line) => serversKey.test(line)) || ", ""],
  ["header needed", D, " || (Object.keys(servers).length > 0 && !lines.some((line) => serversHeader.test(line)))", ""],
  ["own header needed", D, "if (start === -1) return false;", "if (start === -1) return true;"],
  ["tables in the entry", D, "!Object.values(entry).some(isObject) && ", ""],
  ["comments in the entry", D, ' && !own.some((line) => line.includes("#"))', ""],
  ["comment below the entry", D, "below.slice(0, below.findLastIndex((line) => !/^\\s*(?:#|$)/u.test(line)) + 1)", "below"],
];
const suites = [["src/profiles.test.ts"], ["src/client-connect.test.ts"], ["test/connect-client.ts"]].map(([f]) => `./apps/engine/${f}`);
const half = Number(process.env["HALF"] ?? 0);
for (const [at, [name, file, from, to]] of faults.entries()) {
  if (at !== 0 && at % 2 !== half) continue;
  const before = fs.readFileSync(file, "utf8"); const actionsBefore = fs.readFileSync(A, "utf8");
  if (from !== "" && !before.includes(from)) { console.log("RESULT fault", name, "NOT FOUND"); continue; }
  let text = from === "" ? before : before.replace(from, () => to);
  if (name === "the request is noted in the queue") text = text.replace("return yield* trial(connecting,", "return yield* (yield* trying(id, programOf(client)))(connecting,");
  fs.writeFileSync(file, text);
  const red: string[] = []; let totals = "";
  for (const suite of suites) {
    const r = Bun.spawnSync([process.execPath, "test", "--timeout", "120000", suite], { env: process.env, stdout: "pipe", stderr: "pipe" });
    const out = r.stderr.toString() + r.stdout.toString();
    red.push(...[...out.matchAll(/^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$/gmu)].map((m) => m[1]!)); totals += ` ${out.match(/(\d+) pass/u)?.[1]}/${out.match(/(\d+) fail/u)?.[1]}`;
  }
  fs.writeFileSync(file, before); fs.writeFileSync(A, actionsBefore);
  if (at === 0 && red.length > 0) console.log("BASE", JSON.stringify(red));
  console.log("RESULT fault", name, red.length === 0 ? "GREEN" : `red ${red.length}`, totals, JSON.stringify([...new Set(red)].slice(0, 4)));
}
