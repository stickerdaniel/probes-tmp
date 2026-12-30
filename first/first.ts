import fs from "node:fs";
import path from "node:path";
import { withPages } from "./setup-pages.ts";
if (process.env.GITHUB_ACTIONS !== "true") throw new Error("hosted runner alone");
const [setups = "", out = ""] = process.argv.slice(2);
const root = path.join(process.env.LOCALAPPDATA ?? "", "OwnMCP");
const ps = (script: string) => Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script]).stdout.toString().trim();
let bad = false;
for (const kind of ["today", "draft", "older"]) {
  ps("Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1; Remove-Item 'HKCU:\\Software\\Example', 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OwnMCP' -Recurse -ErrorAction SilentlyContinue");
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  const folder = path.join(out, kind);
  fs.mkdirSync(folder, { recursive: true });
  const looker = Bun.spawn(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(import.meta.dir, "look.ps1"), folder], { stdin: "ignore", stdout: "ignore", stderr: "inherit" });
  while (!fs.existsSync(path.join(folder, "windows.txt"))) await Bun.sleep(100);
  const began = performance.now();
  let isOver = false;
  const { exitCode, pages, stderr } = await withPages(path.join(setups, `setup-${kind}.exe`), async (setup) => {
    const timer = setTimeout(() => { isOver = true; setup.kill(); }, 50_000);
    await setup.exited;
    clearTimeout(timer);
  });
  const files = fs.existsSync(root) ? fs.readdirSync(root).length : 0;
  await Bun.sleep(1500);
  looker.kill();
  if (isOver || exitCode !== 0 || files === 0) bad = true;
  const seen = fs.readFileSync(path.join(folder, "windows.txt"), "utf8");
  console.log(`##### ${kind}\n${seen}`);
  const text = `${isOver ? "HANGS" : "ends"} exit ${exitCode} after ${Math.round(performance.now() - began)} ms, files ${files}, pages ${JSON.stringify(pages)}, stderr ${JSON.stringify(stderr.slice(0, 1500))}\n${seen.slice(-2500)}`;
  console.log(`::notice title=${kind}::${text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
}
process.exit(bad ? 1 : 0);
