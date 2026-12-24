import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const name = "dev.ownmcp.desktop";
const windows = process.platform === "win32";

const attempt = (what: string, work: () => string) => {
  try {
    return [what, `OK ${work()}`];
  } catch (error) {
    return [what, `refused ${(error as NodeJS.ErrnoException).code ?? String(error)}`];
  }
};

const dialed = (endpoint: string) =>
  new Promise<string>((resolve) => {
    const socket = net.connect(endpoint);
    const late = setTimeout(() => (socket.destroy(), resolve("no answer in 5 s")), 5_000);
    const end = (text: string) => (clearTimeout(late), socket.destroy(), resolve(text));
    socket.on("connect", () => end("OK connected"));
    socket.on("error", (error: NodeJS.ErrnoException) => end(`refused ${error.code}`));
  });

const seen = async (data: string, endpoint: string) => {
  const profile = path.join(data, "browser", "6162", "profile", "Default");
  const rows = [
    attempt("who", () => os.userInfo().username),
    attempt("list the data folder", () => `${readdirSync(data).length} entries`),
    attempt("list the profile of an account", () => `${readdirSync(profile).length} entries`),
    attempt("read a file in the profile", () => readFileSync(path.join(profile, "marker"), "utf8")),
    attempt("write into the profile", () => (writeFileSync(path.join(profile, `written-${process.pid}`), "x"), "written")),
    attempt("list the folder of the socket", () => (windows ? "not on Windows" : `${readdirSync(path.dirname(endpoint)).length} entries`)),
  ];
  return Object.fromEntries([...rows, ["connect to the engine", await dialed(endpoint)]]);
};

const [role, data = "", endpoint = "", out = ""] = process.argv.slice(2);
if (role === "look") {
  const text = JSON.stringify(await seen(data, endpoint), null, 1);
  if (out === "") console.log(text);
  else writeFileSync(out, text);
  process.exit(0);
}

const run = (command: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(command);
  const text = `${stdout}${stderr}`.trim();
  if (exitCode !== 0) console.log(`${command[0]} exit ${exitCode}: ${text.slice(0, 400)}`);
  return text;
};
const home = os.homedir();
const folder = { darwin: path.join(home, "Library", "Application Support", name), win32: path.join(process.env["LOCALAPPDATA"] ?? "", name) }[process.platform as string] ?? path.join(home, ".local", "share", name);
const open = path.join(windows ? "C:\\" : "/tmp", "su");
mkdirSync(open, { recursive: true });
const bun = path.join(open, windows ? "bun.exe" : "bun");
copyFileSync(process.execPath, bun);
copyFileSync(import.meta.path, path.join(open, "look.ts"));
if (!windows) {
  for (const place of [open, bun, home, ...(process.platform === "darwin" ? [path.join(home, "Library"), path.join(home, "Library", "Application Support")] : [])]) chmodSync(place, 0o755);
}
if (process.platform === "linux") run(["sudo", "loginctl", "enable-linger", os.userInfo().username]);
await Bun.sleep(1_000);

const engine = Bun.spawn(["bun", path.join(import.meta.dir, "../src/main.ts"), "daemon"], { stdout: "inherit", stderr: "inherit", env: { ...process.env } });
const sid = windows ? (/S-1-5-[0-9-]+/.exec(run(["whoami", "/user"]))?.[0] ?? "") : "";
const place = { win32: `\\\\.\\pipe\\${name}-${sid}`, darwin: path.join(folder, "engine.sock") }[process.platform as string] ?? path.join("/run/user", String(process.getuid?.()), name, "engine.sock");
for (let n = 0; n < 60 && (windows ? (await dialed(place)) !== "OK connected" : !existsSync(place)); n++) await Bun.sleep(500);
const profile = path.join(folder, "browser", "6162", "profile", "Default");
mkdirSync(profile, { recursive: true });
writeFileSync(path.join(profile, "marker"), "private text");

console.log("== the user of the engine");
console.log(JSON.stringify(await seen(folder, place), null, 1));
if (windows) {
  const result = path.join(open, "seen.json");
  const script = path.join(open, "as-other.ps1");
  const word = `Xy9!${crypto.randomUUID()}`;
  writeFileSync(
    script,
    `$ErrorActionPreference = 'Stop'
$word = ConvertTo-SecureString '${word}' -AsPlainText -Force
New-LocalUser -Name other -Password $word | Out-Null
Add-LocalGroupMember -Group Users -Member other -ErrorAction SilentlyContinue
$who = New-Object System.Management.Automation.PSCredential('other', $word)
Start-Process -FilePath '${bun}' -Credential $who -WorkingDirectory '${open}' -ArgumentList 'run','look.ts','look','"${folder}"','"${place}"','${result}' -Wait
`,
  );
  console.log(run(["icacls", open, "/grant", "Everyone:(OI)(CI)M"]).split("\n").at(-1));
  console.log(run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script]));
  console.log("== another user of the device");
  console.log(existsSync(result) ? readFileSync(result, "utf8") : "no result");
} else {
  if (process.platform === "linux") run(["sudo", "useradd", "--create-home", "other"]);
  else run(["sudo", "sysadminctl", "-addUser", "other", "-password", crypto.randomUUID()]);
  console.log("== another user of the device");
  console.log(run(["sudo", "-u", "other", "-H", bun, "run", path.join(open, "look.ts"), "look", folder, place]));
}
engine.kill();
process.exit(0);
