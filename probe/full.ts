import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statfsSync, statSync, truncateSync, writeSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [volume = "", check = "", fixtures = ""] = process.argv.slice(2);
const store = path.join(volume, "store");
const state = path.join(store, "trust.json");
const filler = path.join(volume, "filler");
let failed = 0;
const row = (name: string, passed: boolean, seen: unknown) => {
  if (!passed) failed += 1;
  console.log(`${passed ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(seen)}`);
};
const refresh = (scenario: string) => {
  const ran = spawnSync(check, [store, path.join(fixtures, "registry-root.json"), `${pathToFileURL(path.join(fixtures, scenario)).href}/`, "recipes.json", "4000000"], { encoding: "utf8" });
  return { status: ran.status, text: `${ran.stdout}${ran.stderr}`.trim().slice(0, 300) };
};
const whole = () => {
  try {
    const value = JSON.parse(readFileSync(state, "utf8"));
    return [value.root, value.timestamp, value.snapshot].map((role) => role.signed.version).join();
  } catch (error) {
    return String(error);
  }
};
const fill = () => {
  const file = openSync(filler, "w");
  try {
    for (const size of [65536, 4096, 512]) {
      try {
        for (;;) writeSync(file, new Uint8Array(size));
      } catch {}
    }
  } finally {
    closeSync(file);
  }
};
let refused = 0;
for (const free of [0, 4096, 8192, 12288, 16384, 24576, 32768]) {
  rmSync(filler, { force: true });
  rmSync(store, { recursive: true, force: true });
  mkdirSync(store);
  const first = refresh("registry-first");
  if (first.status !== 0) throw new Error(`The first state failed: ${first.text}`);
  const before = readFileSync(state);
  fill();
  truncateSync(filler, Math.max(0, statSync(filler).size - free));
  const full = refresh("registry-news");
  const after = existsSync(state) ? readFileSync(state) : undefined;
  if (full.status !== 0) refused += 1;
  row(`${free} free bytes, ${full.status === 0 ? "passed" : "refused"}`, full.status === 0 ? whole() === "1,1001,1001" : after?.equals(before) === true, { ...full, versions: whole() });
  rmSync(filler, { force: true });
  const started = performance.now();
  const plain = () => {
    const room = path.join(volume, "room");
    try {
      const file = openSync(room, "w");
      try {
        writeSync(file, new Uint8Array(4096));
      } finally {
        closeSync(file);
      }
      return "fits";
    } catch (error) {
      return String(error).slice(0, 60);
    } finally {
      rmSync(room, { force: true });
    }
  };
  let again = refresh("registry-news");
  const direct = again.status === 0;
  if (!direct) {
    const { bavail, bsize } = statfsSync(volume);
    console.log(`NOTE ${free}: refused right after the removal, statfs says ${bavail * bsize} free, a plain write of 4 KiB: ${plain()}, state ${whole()}`);
    while (again.status !== 0 && performance.now() - started < 30_000) {
      await Bun.sleep(10);
      again = refresh("registry-news");
    }
    console.log(`NOTE ${free}: the refresh passes ${Math.round(performance.now() - started)} ms after the removal`);
  }
  console.log(`DIRECT ${direct}`);
  row(`${free} free bytes, with room again`, again.status === 0 && whole() === "1,1001,1001", { ...again, versions: whole() });
}
row("the full volume refused at least one refresh", refused > 0, refused);
process.exitCode = failed === 0 ? 0 : 1;
