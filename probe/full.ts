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
  const freed = () => {
    const { bavail, bsize } = statfsSync(volume);
    return bavail * bsize;
  };
  const atOnce = freed();
  const started = performance.now();
  const room = path.join(volume, "room");
  for (;;) {
    try {
      const file = openSync(room, "w");
      try {
        writeSync(file, new Uint8Array(262144));
      } finally {
        closeSync(file);
      }
      break;
    } catch (error) {
      if (performance.now() - started > 30_000) throw error;
      await Bun.sleep(20);
    } finally {
      rmSync(room, { force: true });
    }
  }
  console.log(`NOTE ${free}: ${atOnce} bytes free right after the removal, a write of 256 KiB fits after ${Math.round(performance.now() - started)} ms, then ${freed()} free`);
  const again = refresh("registry-news");
  row(`${free} free bytes, with room again`, again.status === 0 && whole() === "1,1001,1001", { ...again, versions: whole() });
}
row("the full volume refused at least one refresh", refused > 0, refused);
process.exitCode = failed === 0 ? 0 : 1;
