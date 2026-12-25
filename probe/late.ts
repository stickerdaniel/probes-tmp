import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { topWindows } from "./win.ts";
import { processes } from "./jobs.ts";
const [tree = "", fix = ""] = process.argv.slice(2);
const { askExplorer } = await import(path.join(tree, "packages/mirror/explorer.ts"));
const { homedir } = await import("node:os");
const place = path.join(process.env["LOCALAPPDATA"] ?? "", "OwnMCP");
const shell = path.join(place, "ownmcp-desktop.exe");
const images = ["ownmcp-desktop.exe", "ownmcp-desktop-real.exe", "ownmcp-engine.exe", "ownmcp-stdio.exe", "ownmcp.exe"];
const close = async () => { for (const image of images) Bun.spawnSync(["taskkill", "/F", "/T", "/IM", image], { timeout: 10_000 }); await Bun.sleep(1_500); };
const say = (what: string, value: unknown) => console.log(`LATE | ${what} | ${JSON.stringify(value)}`);
const windows = () => topWindows().map(({ window, type, title }) => ({ window, name: `${type} "${title}"` }));
const command = (programs: string) => [path.join(programs, "ownmcp.exe"), "status", "show"];
writeFileSync(path.join(place, "probe-delay"), "0");
for (const pause of [0, 100, 300, 700, 1_500, 5_000]) for (const round of [1, 2]) {
  await close();
  rmSync(path.join(place, "probe-once"), { force: true });
  const known = new Set(windows().map(({ window }) => window));
  const seen = new Set<string>();
  let on = true;
  const looking = (async () => { for (; on; await Bun.sleep(100)) for (const { window, name } of windows()) if (!known.has(window)) seen.add(name); })();
  const first = Bun.spawn(command(fix), { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  await Bun.sleep(pause);
  const said = await askExplorer(shell, ["--background"], homedir());
  const exit = await first.exited;
  await Bun.sleep(5_000);
  on = false;
  await looking;
  const all = processes();
  say(`started by itself, ${pause} ms later through Explorer, round ${round}`, { said, exit, apps: all.filter(({ image }) => image === "ownmcp-desktop-real.exe").length, engines: all.filter(({ image }) => image === "ownmcp-engine.exe").length, answersNow: Bun.spawnSync(command(fix), { timeout: 45_000 }).exitCode, windows: [...seen] });
}
await close();
{
  const known = new Set(windows().map(({ window }) => window));
  Bun.spawnSync(command(fix), { timeout: 45_000 });
  await Bun.sleep(1_500);
  const alone = windows().filter(({ window }) => !known.has(window)).map(({ name }) => name);
  Bun.spawn([shell], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  await Bun.sleep(5_000);
  say("control: one start with --background, then a start without it", { alone, after: windows().filter(({ window }) => !known.has(window)).map(({ name }) => name) });
}
await close();
process.exit(0);
