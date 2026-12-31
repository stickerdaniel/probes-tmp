import fs from "node:fs";
import path from "node:path";
import { withPages as byClick } from "./setup-pages.ts";
import { withPages as byCommand } from "./setup-pages-command.ts";
import { withPages as byMouse } from "./setup-pages-mouse.ts";
if (process.env.GITHUB_ACTIONS !== "true") throw new Error("hosted runner alone");
const [setups = "", out = ""] = process.argv.slice(2);
const root = path.join(process.env.LOCALAPPDATA ?? "", "OwnMCP");
const ps = (script: string) => Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script]).stdout.toString().trim();
let bad = false;
for (const [how, withPages] of [["mouse", byMouse], ["command", byCommand], ["click", byClick]] as const) for (const kind of ["today", "older"]) {
  ps("Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1; Remove-Item 'HKCU:\\Software\\Example', 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OwnMCP' -Recurse -ErrorAction SilentlyContinue");
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  const folder = path.join(out, `${kind}-${how}`);
  fs.mkdirSync(folder, { recursive: true });
  const looker = Bun.spawn(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(import.meta.dir, "look.ps1"), folder], { stdin: "ignore", stdout: "ignore", stderr: "inherit" });
  for (let waited = 0; waited < 200 && !fs.existsSync(path.join(folder, "windows.txt")); waited++) await Bun.sleep(100);
  console.log(`${new Date().toISOString()} ${kind} ${how}: the watcher ${fs.existsSync(path.join(folder, "windows.txt")) ? "writes" : "is silent"}`);
  process.env.CLICKS = path.join(folder, "clicks.txt");
  fs.writeFileSync(process.env.CLICKS, "");
  const began = performance.now();
  let isOver = false;
  const { exitCode, pages, stderr } = await withPages(path.join(setups, `setup-${kind}.exe`), async (setup) => {
    const timer = setTimeout(() => { isOver = true; setup.kill(); }, 40_000);
    await setup.exited;
    clearTimeout(timer);
  });
  const files = fs.existsSync(root) ? fs.readdirSync(root).length : 0;
  await Bun.sleep(1500);
  looker.kill();
  if (how !== "click" && (isOver || exitCode !== 0 || files === 0)) bad = true;
  const seen = fs.existsSync(path.join(folder, "windows.txt")) ? fs.readFileSync(path.join(folder, "windows.txt"), "utf8") : "";
  const clicks = fs.readFileSync(process.env.CLICKS, "utf8");
  console.log(`##### ${kind} ${how}\n${clicks}\n${seen}`);
  const text = `${isOver ? "HANGS" : "ends"} exit ${exitCode} after ${Math.round(performance.now() - began)} ms, files ${files}, pages ${JSON.stringify(pages)}, stderr ${JSON.stringify(stderr.slice(0, 1500))}\n${clicks.split("\n").map((line) => line.slice(0, 260)).filter((line, at, all) => line.slice(13) !== all[at - 1]?.slice(13)).slice(-14).join("\n")}\n${seen.slice(-1200)}`;
  console.log(`::notice title=${kind} ${how}::${text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
}
process.exit(bad ? 1 : 0);
