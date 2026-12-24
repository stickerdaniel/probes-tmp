import sys
p = "packages/browser/windows.ts"
s = open(p, encoding="utf8").read()
s = s.replace("export const startWithoutHandles =", "const startOfToday =", 1)
at = s.index("const makeDesktop")
s = s[:at] + '''const throughExplorer = `$ErrorActionPreference = "Stop"
$handle = 0
$desktop = (New-Object -ComObject Shell.Application).Windows().FindWindowSW(0, 0, 8, [ref]$handle, 1)
if ($null -eq $desktop) { throw "no desktop window" }
$desktop.Document.Application.ShellExecute($env:PROBE_FILE, $env:PROBE_ARGS, $env:PROBE_FOLDER, "open", 10)`;

export const startWithoutHandles = (executable: string, args: ReadonlyArray<string>, directory: string) => {
  const from = performance.now();
  if (!require("node:fs").existsSync(executable)) throw new Error("the app is missing");
  const ran = Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", throughExplorer], { env: { ...process.env, PROBE_FILE: executable, PROBE_ARGS: args.join(" "), PROBE_FOLDER: directory }, stdin: "ignore", stdout: "ignore", stderr: "pipe", windowsHide: true });
  const way = ran.exitCode === 0 ? "explorer" : "start of today";
  if (process.env["PROBE_WAY"]) require("node:fs").appendFileSync(process.env["PROBE_WAY"], `${way} after ${Math.round(performance.now() - from)} ms ${ran.stderr.toString().trim().slice(0, 200)}\\n`);
  if (ran.exitCode !== 0) startOfToday(executable, args, directory);
};

''' + s[at:]
open(p, "w", encoding="utf8", newline="\n").write(s)
