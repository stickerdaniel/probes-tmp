import fs from "node:fs";
import path from "node:path";
import { Effect } from "effect";
import { helperOf, makeReach } from "../app/apps/engine/src/clients/reach.ts";

const [engine = ""] = process.argv.slice(2);
const here = process.cwd();
const silent = path.join(here, "silent");
const healthy = path.join(here, "healthy");
fs.mkdirSync(healthy, { recursive: true });
for (const name of ["one.txt", "two.txt", "three.txt", "four.txt"]) fs.writeFileSync(path.join(healthy, name), "x");
for (let folder = 0; folder < 80; folder += 1) {
  fs.mkdirSync(path.join(here, "served", `f${folder}`), { recursive: true });
  fs.writeFileSync(path.join(here, "served", `f${folder}`, "a.txt"), "x");
}
fs.symlinkSync("Z:\\f79\\a.txt", path.join(healthy, "link.txt"), "file");

const helpers = () => Number(Bun.spawnSync(["powershell", "-NoProfile", "-Command", "@(Get-Process ownmcp-engine* -ErrorAction SilentlyContinue).Count"]).stdout.toString().trim());
const line = (label: string, more: object) => fs.writeSync(1, `${JSON.stringify({ label, ...more })}\n`);
const timed = async (reach: ReturnType<typeof makeReach>, file: string) => {
  const begun = performance.now();
  const answers = await Effect.runPromise(reach.answers(file));
  return { answers, ms: Math.round(performance.now() - begun) };
};
const onDrive = (from: number, count: number) => Array.from({ length: count }, (_, index) => `Z:\\f${from + index}\\a.txt`);
const counted = (all: ReadonlyArray<{ answers: boolean; ms: number }>) => ({ true: all.filter(({ answers }) => answers).length, false: all.filter(({ answers }) => !answers).length, longestMs: Math.max(...all.map(({ ms }) => ms)) });

const round = async (label: string, from: number, count: number) => {
  const reach = makeReach(helperOf([engine]));
  await Effect.runPromise(reach.ready);
  line(`${label}, drive answers`, counted(await Promise.all(onDrive(from, 2).map((file) => timed(reach, file)))));
  await Bun.sleep(300);
  fs.writeFileSync(silent, "");
  const drive = onDrive(from + 2, count);
  const [away, first] = await Promise.all([Promise.all(drive.map((file) => timed(reach, file))), timed(reach, path.join(healthy, "one.txt"))]);
  line(`${label}, drive silent`, { drive: counted(away), healthyAtTheSameTime: first });
  line(`${label}, healthy file afterwards`, await timed(reach, path.join(healthy, "two.txt")));
  const [linked, beside] = await Promise.all([timed(reach, path.join(healthy, "link.txt")), timed(reach, path.join(healthy, "three.txt"))]);
  line(`${label}, link into the drive`, { linked, beside, after: await timed(reach, path.join(healthy, "four.txt")), helpers: helpers() });
  const back = Effect.runPromise(reach.whenAnswers(drive[0] ?? ""));
  const begun = performance.now();
  fs.rmSync(silent);
  line(`${label}, drive answers again`, { settled: await Promise.race([back.then(() => true), Bun.sleep(60_000).then(() => false)]), ms: Math.round(performance.now() - begun) });
  await Bun.sleep(3000);
  line(`${label}, drive again`, { ...(await timed(reach, drive[0] ?? "")), helpers: helpers() });
};

await round("ten folders", 0, 10);
await round("forty folders", 20, 40);
process.exit(0);
