import fs from "node:fs";
import path from "node:path";
import { consoleWindows, kernel, startBare } from "./win.ts";
const [label = "", tree = ""] = process.argv.slice(2);
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const local = process.env["LOCALAPPDATA"] ?? "";
const place = path.join(local, "OwnMCP");
const logs = [path.join(local, "dev.ownmcp.desktop", "logs", "engine.log"), path.join(process.env["APPDATA"] ?? "", "dev.ownmcp.desktop", "logs", "engine.log")];
const size = () => logs.reduce((sum, file) => sum + (fs.existsSync(file) ? fs.statSync(file).size : 0), 0);
const count = (image: string) => Bun.spawnSync(["tasklist", "/FO", "CSV", "/NH", "/FI", `IMAGENAME eq ${image}`], { windowsHide: true }).stdout.toString().split("\n").filter((line) => line.startsWith(`"${image}`)).length;
const stop = async () => {
  for (const image of ["ownmcp-desktop.exe", "ownmcp-engine.exe"]) Bun.spawnSync(["taskkill", "/F", "/T", "/IM", image], { windowsHide: true });
  await Bun.sleep(2_000);
};
for (const [program, args] of [["ownmcp.exe", ["status", "show"]], ["ownmcp-stdio.exe", stdioIn(process.env).slice(1)]] as const) {
  for (const [parent, creation, nullHandles] of [["null handles", 0, true], ["detached, no console", 0x8, false], ["detached and null handles", 0x8, true]] as const) {
    await stop();
    const before = size();
    const known = new Set(consoleWindows());
    const windows = new Map<string, { from: number; to: number }>();
    const at = Date.now();
    const started = startBare(path.join(place, program), args, creation, nullHandles);
    let ended: number | undefined;
    while (Date.now() - at < 9_000) {
      if (ended === undefined && kernel.WaitForSingleObject(started.process, 0) === 0) ended = Date.now() - at;
      for (const seen of consoleWindows()) if (!known.has(seen)) windows.set(seen, { from: windows.get(seen)?.from ?? Date.now() - at, to: Date.now() - at });
      await Bun.sleep(5);
    }
    const code = new Uint32Array(1);
    kernel.GetExitCodeProcess(started.process, code);
    const log = logs.filter((file) => fs.existsSync(file)).map((file) => fs.readFileSync(file, "utf8").trim().split("\n").at(-1)?.slice(0, 160));
    console.log(`BARE ${label} | ${program} | ${parent} | exit ${ended === undefined ? "runs on" : `${code[0]} after ${ended} ms`} | apps ${count("ownmcp-desktop.exe")}, engines ${count("ownmcp-engine.exe")} | log grew by ${size() - before} bytes, last ${JSON.stringify(log)} | console windows ${JSON.stringify([...windows].map(([name, time]) => `${name} ${time.from}-${time.to} ms`))}`);
    if (ended === undefined) Bun.spawnSync(["taskkill", "/F", "/PID", String(started.pid)]);
  }
}
await stop();
process.exit(0);
