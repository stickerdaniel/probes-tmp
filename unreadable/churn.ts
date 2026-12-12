import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect, Exit } from "effect";
import { holdersOf, processTable, type Row } from "../processes.ts";
import { clearLeftovers, layoutIn } from "../profile.ts";

const directory = mkdtempSync(path.join(tmpdir(), "churn-"));
const fake = path.join(directory, "chrome.exe");
copyFileSync(path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "cmd.exe"), fake);
const layout = layoutIn(directory);
let churning = true;
const churn = async () => {
  while (churning) await Bun.spawn([fake, "/d", "/c", "exit"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).exited;
};
const workers = Array.from({ length: 12 }, churn);
await Bun.sleep(1000);

const key = (row: Row) => `${row.pid}@${row.created}`;
const unreadableRows: Array<Row> = [];
let goneNext = 0;
let scans = 0;
const deadline = Date.now() + 120_000;
while (Date.now() < deadline) {
  const rows = await Effect.runPromise(processTable("win32"));
  scans++;
  const found = holdersOf("win32", rows, layout.profile).unreadable;
  if (found.length > 0) {
    const next = new Set((await Effect.runPromise(processTable("win32"))).map(key));
    scans++;
    for (const row of found) {
      unreadableRows.push(row);
      if (!next.has(key(row))) goneNext++;
    }
  }
}
console.log(JSON.stringify({ scans, unreadable: unreadableRows.length, goneOnNextScan: goneNext, sample: unreadableRows.slice(0, 5) }));

let oldFailures = 0;
let newFailures = 0;
const reasons: Record<string, number> = {};
for (let attempt = 0; attempt < 60; attempt++) {
  const rows = await Effect.runPromise(processTable("win32"));
  if (holdersOf("win32", rows, layout.profile).unreadable.length > 0) oldFailures++;
  const exit = await Effect.runPromiseExit(clearLeftovers(layout, "win32"));
  if (Exit.isFailure(exit)) {
    newFailures++;
    const text = String(exit.cause);
    reasons[text.slice(0, 120)] = (reasons[text.slice(0, 120)] ?? 0) + 1;
  }
}
console.log(JSON.stringify({ attempts: 60, oldOneShotFailures: oldFailures, clearLeftoversFailures: newFailures, reasons }));
churning = false;
await Promise.all(workers);
