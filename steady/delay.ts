import { readFileSync, writeFileSync } from "node:fs";

const file = "apps/engine/src/connect.ts";
const before = "      if (known !== undefined) yield* Effect.interruptible(Effect.timeoutOption(another(held, known, finishIn(held)), followWithin));\n      return yield* seen(held);";
const text = readFileSync(file, "utf8");
if (text.split(before).length !== 2) throw new Error("The place of the delay is not there exactly once.");
writeFileSync(file, text.replace(before, before.replace("      return", '      yield* Effect.sleep("1500 millis");\n      return')));
