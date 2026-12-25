import path from "node:path";
import { buildLaunchers } from "../build.ts";
import { buildEngine, run, scratch, startDaemon } from "./harness.ts";

export type Ran = Awaited<ReturnType<typeof run>>;
export const shown = (ran: Ran) => `exit ${ran.exitCode}, stderr ${JSON.stringify(ran.stderr.trim().slice(-400))}`;
export const endAll = async (file: string) => {
  await run(["pkill", "-KILL", "-x", path.basename(file)]);
};
const source = async () => {
  const bin = scratch("from-source");
  const engine = await buildEngine(bin);
  const [command = ""] = await buildLaunchers(bin);
  const install = async () => {
    const env = Object.fromEntries(Object.entries(process.env).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]])));
    await startDaemon(engine, env, bin);
    return run([command, "status", "show", "--json"], { env });
  };
  return { install, remove: () => run(["true"]), command, shell: "/nowhere/ownmcp-desktop", engine };
};
export const targets: Partial<Record<NodeJS.Platform, (bundle: string) => ReturnType<typeof source>>> = { linux: source };
