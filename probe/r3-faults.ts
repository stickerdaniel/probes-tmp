import fs from "node:fs";
const P = "apps/engine/src/profiles.ts", C = "apps/engine/src/clients/configurator.ts", D = "apps/engine/src/clients/document.ts", F = "apps/engine/src/clients/files.ts", R = "packages/actions/reports.ts";
const faults: [string, string, string, string][] = [
  ["no fault", P, "", ""],
  ["the undo takes no removal permit", P, "const result = yield* removalOf(program).withPermit(\n", "const result = yield* ((work: any) => work)(\n"],
  ["the connect takes no removal permit", P, "      removalOf(program).withPermit(\n        Effect.sync((): Trial", "      ((work: any) => work)(\n        Effect.sync((): Trial"],
  ["an ended connect does not wait", P, "const removed = removalOf(program).withPermit(Effect.void);", "const removed = Effect.void;"],
  ["the entry goes before the access", P, "const { ended } = yield* end;\n            return { ended, left: yield* leaving };", "const left = yield* leaving;\n            const { ended } = yield* end;\n            return { ended, left };"],
  ["the permit is held while calls run", P, "return { ended, left: yield* leaving };", "const left = yield* leaving; yield* Effect.timeoutOption(quietOf(program), quietWithin);\n            return { ended, left };"],
  ["the entry goes after the calls", P, "return { ended, left: yield* leaving };", "yield* Effect.timeoutOption(quietOf(program), quietWithin);\n            return { ended, left: yield* leaving };"],
  ["the undo does not wait for calls", P, "if (Option.isNone(yield* Effect.timeoutOption(quietOf(program), quietWithin)))", "if (false)"],
  ["one permit for all programs", P, "const known = removals.get(program);", 'program = "all"; const known = removals.get(program);'],
  ["a failed own test does not look", C, "Effect.tapError(tested(launch), () => ready)", "tested(launch)"],
  ["always looks at the end", C, "(asked || state === \"unresolved\" ? Effect.void : ready)", "(state === \"unresolved\" ? Effect.void : ready)"],
  ["unresolved opens", C, "(asked || state === \"unresolved\" ? Effect.void : ready)", "(asked ? Effect.void : ready)"],
  ["never looks at the end", C, "(asked || state === \"unresolved\" ? Effect.void : ready)", "Effect.void"],
  ["whole without form", C, 'form === "plain" && isBare(client, entry) && (', "isBare(client, entry) && ("],
  ["whole without bare", C, 'form === "plain" && isBare(client, entry) && (', 'form === "plain" && ('],
  ["no command for inline", C, 'formIn(seen) === "inline" ? (writerOf(system, client) ?? client).commands : ', ""],
  ["command of the client itself", C, "(writerOf(system, client) ?? client).commands", "client.commands"],
  ["command for ordinary files", C, 'client.writer === "appServer" ? undefined : client.commands', "client.commands"],
  ["form is not looked at before the write", C, ' || formIn(after) !== "plain") return { after', ") return { after"],
  ["undo step without form", C, "removeStep(client, seen)", "removeStep(client)"],
  ["undo step after the write without form", C, "removeStep(client, after)", "removeStep(client)"],
  ["winner without form", C, "addStep(client, wanted, winner)", "addStep(client, wanted)"],
  ["connect step without form", C, "addStep(client, wanted, seen)] as const", "addStep(client, wanted)] as const"],
  ["the file is not opened", F, '      fs.closeSync(fs.openSync(file, "r+"));\n', ""],
  ["the file is opened with w", F, 'fs.openSync(file, "r+")', 'fs.openSync(file, "w")'],
  ["the folder is not looked at", F, "      fs.accessSync(path.dirname(fs.realpathSync(file)), fs.constants.W_OK);\n", ""],
  ["own header missing is plain", D, 'if (start === -1) return "inline";', 'if (start === -1) return "plain";'],
  ["own header missing is extended", D, 'if (start === -1) return "inline";', 'if (start === -1) return "extended";'],
  ["extended is plain", D, '? "extended" : "plain";', '? "plain" : "plain";'],
  ["extended is inline", D, '? "extended" : "plain";', '? "inline" : "plain";'],
  ["report of the value", R, 'key.endsWith(".args")', "false"],
];
const files = ["./apps/engine/src/profiles.test.ts", "./apps/engine/src/client-connect.test.ts", "./apps/engine/test/connect-client.ts", "./packages/actions/reports.test.ts"];
for (const [name, file, from, to] of faults) {
  const before = fs.readFileSync(file, "utf8"); if (from !== "" && !before.includes(from)) { console.log("RESULT fault", name, "NOT FOUND"); continue; }
  fs.writeFileSync(file, from === "" ? before : before.replace(from, () => to));
  const outs = await Promise.all((file === P ? files.slice(0, 2) : files).map(async (suite) => { const r = Bun.spawn([process.execPath, "test", "--timeout", "40000", suite], { env: process.env, stdout: "pipe", stderr: "pipe" }); const [a, b] = await Promise.all([new Response(r.stderr).text(), new Response(r.stdout).text(), r.exited]); return a + b; }));
  fs.writeFileSync(file, before);
  const red = outs.flatMap((out) => [...out.matchAll(/^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$/gmu)].map((m) => m[1]!));
  console.log("RESULT fault", name, red.length === 0 ? "GREEN" : `red ${red.length}`, outs.map((o) => `${o.match(/(\d+) pass/u)?.[1]}/${o.match(/(\d+) fail/u)?.[1]}`).join(" "), JSON.stringify([...new Set(red)].slice(0, 3)));
}
