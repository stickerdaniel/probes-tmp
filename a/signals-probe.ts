import fs from "node:fs";
import path from "node:path";
import { localClients, type Signal } from "@ownmcp.dev/actions/clients";
import { system } from "../system.ts";
import { isExecutable, placesOf } from "./detect.ts";
import { destinationOf, surroundingsOf } from "./places.ts";

type Case = { readonly name: string; readonly clients: ReadonlyArray<string>; readonly install: string; readonly version: string; readonly remove: string; readonly start: string };

const brew = (cask: string) => ({ install: `brew install --cask ${cask}`, remove: `brew uninstall --cask ${cask}` });
const npm = (name: string) => ({ install: `npm install -g ${name}`, remove: `npm uninstall -g ${name}` });
const winget = (id: string) => ({
  install: `winget install --exact --id ${id} --silent --accept-source-agreements --accept-package-agreements --disable-interactivity`,
  remove: `winget uninstall --exact --id ${id} --silent --accept-source-agreements --disable-interactivity`,
});
const plist = (app: string) => `defaults read "${app}/Contents/Info.plist" CFBundleShortVersionString`;
const launcher = (name: string) => `p="$(command -v ${name})"; echo "removing $p"; rm -f "$p"`;
const psLauncher = (name: string) => `$p=(Get-Command ${name} -ErrorAction Stop).Source; Write-Output "removing $p"; Remove-Item $p -Force`;

const opened = (app: string) => `open -a "${app}"; sleep 25; pkill -f "/Applications/${app}.app" || true`;
const startedFrom = (name: string) =>
  `$found = Get-ChildItem "$env:LOCALAPPDATA","$env:ProgramFiles" -Filter "${name}.exe" -Recurse -Depth 5 -ErrorAction SilentlyContinue | Select-Object -First 1; Write-Output "exe $($found.FullName)"; if ($found) { Start-Process $found.FullName } else { Get-AppxPackage *${name}* | ForEach-Object { Start-Process "shell:AppsFolder\\$($_.PackageFamilyName)!${name}" } }; Start-Sleep 25; Get-Process ${name} -ErrorAction SilentlyContinue | Stop-Process -Force`;

const tap = process.env["TAP"] ?? "";
const entry = (bun: string) => JSON.stringify({ mcpServers: { tap: { command: bun, args: [tap, `${tap}.log`] } } });
const prepared = `mkdir -p ~/.gemini/config && printf '%s' '${entry(process.execPath)}' > ~/.gemini/config/mcp_config.json`;
const told = `cat "${tap}.log" 2>/dev/null | head -c 1500`;
const ps = (text: string) => text.replaceAll("'", "''");
const cases: Record<string, ReadonlyArray<Case>> = {
  darwin: [
    { name: "Antigravity CLI, install script", clients: ["antigravity-cli"], install: "curl -fsSL https://antigravity.google/cli/install.sh | bash", version: "agy --version", start: "agy mcp list", remove: "rm -f ~/.local/bin/agy" },
    { name: "Antigravity, disk image", clients: ["antigravity-desktop"], install: `curl -fsSL -o "$RUNNER_TEMP/app.dmg" https://storage.googleapis.com/antigravity-public/antigravity-hub/2.43.1-4643048328658944/darwin-arm/Antigravity.dmg && mkdir -p "$RUNNER_TEMP/app" && hdiutil attach -nobrowse -quiet -mountpoint "$RUNNER_TEMP/app" "$RUNNER_TEMP/app.dmg" && ls "$RUNNER_TEMP/app" && cp -R "$RUNNER_TEMP/app/"*.app /Applications/; hdiutil detach -quiet "$RUNNER_TEMP/app"`, version: plist("/Applications/Antigravity.app"), start: `${prepared}; open -a Antigravity; for i in $(seq 80); do [ -s "${tap}.log" ] && break; sleep 1; done; sleep 4; echo "after $i s"; pgrep -fl Antigravity | cut -c1-120 | head -4; ls -t ~/Library/Logs/Antigravity* ~/Library/Application\\ Support/Antigravity*/logs 2>/dev/null | head; pkill -f "/Applications/Antigravity.app" || true; ${told}`, remove: `rm -rf "/Applications/Antigravity.app"` },
  ],
  linux: [
    { name: "Antigravity CLI, install script", clients: ["antigravity-cli"], install: "curl -fsSL https://antigravity.google/cli/install.sh | bash", version: "agy --version", start: "agy mcp list", remove: "rm -f ~/.local/bin/agy" },
    { name: "Antigravity, DEB", clients: ["antigravity-desktop"], install: `curl -fsSL -o "$RUNNER_TEMP/app.deb" https://storage.googleapis.com/antigravity-public/antigravity-hub/2.43.1-4643048328658944/linux-x64/Antigravity.deb && sudo apt-get install -y -qq "$RUNNER_TEMP/app.deb"`, version: "dpkg-query -W -f '${Version}' antigravity-app", start: `${prepared}; (timeout 30 xvfb-run -a antigravity-app --no-sandbox >/dev/null 2>&1 || true); ${told}`, remove: "sudo apt-get remove -y -qq antigravity-app" },
  ],
  win32: [
    { name: "Antigravity CLI, install script", clients: ["antigravity-cli"], install: "irm https://antigravity.google/cli/install.ps1 | iex", version: "agy --version", start: "agy mcp list", remove: 'Remove-Item "$env:LOCALAPPDATA\\agy\\bin\\agy.exe" -Force' },
    { name: "Antigravity, installer", clients: ["antigravity-desktop"], install: `curl.exe -fsSL -o "$env:RUNNER_TEMP\\app.exe" https://storage.googleapis.com/antigravity-public/antigravity-hub/2.43.1-4643048328658944/windows-x64/Antigravity-x64.exe; Start-Process "$env:RUNNER_TEMP\\app.exe" -ArgumentList "/S" -Wait; Get-ChildItem "$env:LOCALAPPDATA\\Programs","$env:ProgramFiles" -Filter "*ntigravity*" -Recurse -Depth 2 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName`, version: '(Get-Item "$env:LOCALAPPDATA\\Programs\\Antigravity\\Antigravity.exe").VersionInfo.ProductVersion', start: `New-Item -ItemType Directory -Force "$env:USERPROFILE\\.gemini\\config" | Out-Null; [IO.File]::WriteAllText("$env:USERPROFILE\\.gemini\\config\\mcp_config.json", '${ps(entry(process.execPath))}'); Start-Process "$env:LOCALAPPDATA\\Programs\\Antigravity\\Antigravity.exe"; $n=0; while (-not (Test-Path "${ps(tap)}.log") -and $n -lt 80) { Start-Sleep 1; $n++ }; Start-Sleep 4; Write-Output "after $n s"; Get-Process | Where-Object { $_.Path -like "*Programs\\Antigravity*" } | Stop-Process -Force; Get-Content "${ps(tap)}.log" -ErrorAction SilentlyContinue | Select-Object -First 6`, remove: 'Start-Sleep 2; Start-Process "$env:LOCALAPPDATA\\Programs\\Antigravity\\Uninstall Antigravity.exe" -ArgumentList "/S" -Wait; Start-Sleep 8' },
  ],
};

const limit = 300_000;

for (const name of Object.keys(process.env)) if (system === "win32" && name !== "PATH" && name.toUpperCase() === "PATH") {
  const value = process.env[name];
  delete process.env[name];
  process.env.PATH = value;
}

const shell = async (script: string, env: Record<string, string | undefined>) => {
  const command = system === "win32" ? ["pwsh", "-NoLogo", "-NoProfile", "-Command", script] : ["bash", "-o", "pipefail", "-c", script];
  const run = Bun.spawn(command, { env, stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: limit, killSignal: "SIGKILL" });
  const [out, err, code] = await Promise.all([new Response(run.stdout).text(), new Response(run.stderr).text(), run.exited]);
  return { code, out: out.trim().slice(-600), err: err.trim().slice(-600) };
};

const started = process.env.PATH ?? "";

const loginPath = async () => {
  if (system === "win32") return `${(await shell("[Environment]::GetEnvironmentVariable('PATH','User') + ';' + [Environment]::GetEnvironmentVariable('PATH','Machine')", process.env)).out};${started}`;
  const asked = system === "darwin" ? ["zsh", "-lic", "printf '\\n%s' \"$PATH\""] : ["bash", "-ic", "printf '\\n%s' \"$PATH\""];
  const run = Bun.spawn(asked, { env: { ...process.env, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" }, stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 20_000 });
  return (await new Response(run.stdout).text()).split("\n").at(-1) ?? "";
};

const statOf = (place: string) => {
  try {
    return fs.statSync(place);
  } catch {
    return undefined;
  }
};

const seen = (clients: ReadonlyArray<string>, searched: string) =>
  localClients
    .filter(({ id }) => clients.includes(id))
    .flatMap((client) =>
      ([...(client.systems[system].signals as ReadonlyArray<Signal>)]).flatMap((signal) =>
        placesOf(system, surroundingsOf(system, { ...process.env, PATH: searched }), signal).flatMap((place) => {
          const info = statOf(place);
          const holds = info !== undefined && (signal.kind === "bundle" || signal.kind === "package" ? info.isDirectory() : info.isFile() && isExecutable(system, info.mode));
          return holds ? [`${client.id} ${signal.kind} ${place}`] : [];
        }),
      ),
    );

const settings = (clients: ReadonlyArray<string>) =>
  localClients
    .filter(({ id }) => clients.includes(id))
    .map((client) => {
      const file = destinationOf(client, system, surroundingsOf(system, process.env));
      const info = file === undefined ? undefined : statOf(file);
      const folder = file === undefined ? undefined : statOf(path.dirname(file));
      return `${client.id} ${file} ${info === undefined ? (folder === undefined ? "no folder" : "no file") : `${info.size} bytes`}`;
    });

const forget = () => {
  const home = system === "win32" ? process.env.USERPROFILE : process.env.HOME;
  const places = [".gemini"];
  for (const place of places) if (home !== undefined) fs.rmSync(path.join(home, place), { recursive: true, force: true, maxRetries: 3 });
};

const after0 = (clients: ReadonlyArray<string>, searched: string) => {
  const folders = [...new Set(seen(clients, searched).filter((line) => / (executable|loginPath) /u.test(line)).map((line) => path.dirname(line.replace(/^\S+ \S+ /u, ""))))];
  return folders.map((folder) => `${folder}${system === "win32" ? ";" : ":"}`).join("");
};

const finder = system === "darwin" ? "/usr/bin:/bin:/usr/sbin:/sbin" : undefined;

const rows = [];
for (const each of cases[system] ?? []) {
  forget();
  const before = seen(each.clients, await loginPath());
  const began = Date.now();
  const installed = await shell(each.install, process.env);
  const login = await loginPath();
  const direct = after0(each.clients, login);
  const both = `${direct}${login}${system === "win32" ? ";" : ":"}${started}`;
  const after = seen(each.clients, login);
  const fromFinder = finder === undefined ? undefined : seen(each.clients, finder);
  const copies = [...new Set(seen(each.clients, login).filter((line) => / (executable|loginPath) /u.test(line)).map((line) => line.replace(/^\S+ \S+ /u, "")))];
  for (const copy of copies) {
    const asked = Bun.spawn([copy, each.version.split(" ")[1] ?? "--version"], { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 20_000 });
    console.log(`DIRECT ${copy}: ${(await new Response(asked.stdout).text()).trim()}`);
  }
  const version = await shell(each.version, { ...process.env, PATH: both });
  const settingsInstalled = settings(each.clients);
  const word = /^(agy) /u.exec(each.version)?.[1];
  const elsewhere = word === undefined ? "" : (await shell(system === "win32" ? `Get-ChildItem "$env:LOCALAPPDATA","$env:USERPROFILE\\.${word}","$env:USERPROFILE\\.local","$env:ProgramFiles\\WinGet" -Include "${word}*.exe","${word}*.cmd" -Recurse -Depth 7 -Force -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName` : `ls -la /usr/bin/${word} /usr/local/bin/${word} ~/.local/bin/${word} ~/.${word}/bin/${word} /opt/homebrew/bin/${word} 2>/dev/null`, process.env)).out;
  const launchers = word === undefined ? "" : (await shell(system === "win32" ? `(Get-Command ${word} -All).Source` : `which -a ${word}`, { ...process.env, PATH: both })).out;
  const first = Bun.spawn(system === "win32" ? ["pwsh", "-NoLogo", "-NoProfile", "-Command", each.start] : ["bash", "-c", each.start], { env: { ...process.env, PATH: both }, stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 110_000, killSignal: "SIGKILL" });
  const firstOut = (await Promise.race([new Response(first.stdout).text(), Bun.sleep(112_000).then(() => "no end")])).trim().slice(0, 2500);
  const settingsStarted = settings(each.clients);
  const removed = await shell(each.remove, { ...process.env, PATH: both });
  const gone = seen(each.clients, await loginPath());
  const verdict = before.length === 0 && after.length > 0 && gone.length === 0 ? "PASS" : after.length === 0 ? "UNSEEN" : "OPEN";
  const row = { name: each.name, verdict, version: version.out, before, after, onOwnPath: seen(each.clients, started), elsewhere, launchers, settingsInstalled, settingsStarted, firstOut, ...(fromFinder === undefined ? {} : { fromFinder }), gone, install: installed.code, installSaid: `${installed.out} | ${installed.err}`, settingsRemoved: settings(each.clients), remove: removed.code, removed: removed.out.slice(-200), removeError: removed.code === 0 ? undefined : removed.err, seconds: Math.round((Date.now() - began) / 1000) };
  rows.push(row);
  console.log(`ROW ${JSON.stringify(row)}`);
}
console.log(`SUMMARY ${system}: ${rows.map(({ name, verdict }) => `${name}=${verdict}`).join("; ")}`);
