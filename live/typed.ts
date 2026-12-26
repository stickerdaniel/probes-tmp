import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const chromes = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"];
const chrome = chromes.find((at) => existsSync(at));
if (chrome === undefined) throw new Error("no Chrome");
const rounds = 24;
const many = process.env["PART"]?.endsWith("many") === true;
const html = { "content-type": "text/html" };
const values = "[history.length, outerWidth, outerHeight, innerWidth, innerHeight, screenX, screenY, document.visibilityState, document.hasFocus()].join('_')";
const seen: Array<string> = [];
let hops = 0, asked = 0;
const target = Bun.serve({
  port: 0, hostname: "127.0.0.1", idleTimeout: 60,
  fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/favicon.ico") return new Response("", { status: 204 });
    const again = url.searchParams.get("again");
    if (again === null) {
      const late = many ? 0 : [0, 0, 30, 100][asked++ % 4] ?? 0;
      await Bun.sleep(late);
      return new Response(`<script>const first = "late" + ${late} + "_" + ${values}, events = []; for (const type of ["focus", "blur", "resize"]) addEventListener(type, () => events.push(type)); setTimeout(() => location.replace("/?hop=${url.searchParams.get("hop") ?? ""}&again=" + first + "_events:" + events.join("-")), 900)</script>`, { headers: html });
    }
    seen.push(again);
    return new Response(url.searchParams.get("hop") === "1" ? `<script>setTimeout(() => { location.href = "http://localhost:${other.port}/" }, 400)</script>` : "good", { headers: html });
  },
});
const other = Bun.serve({
  port: 0, hostname: "localhost", idleTimeout: 60,
  fetch: (request) => {
    if (new URL(request.url).pathname === "/favicon.ico") return new Response("", { status: 204 });
    hops += 1;
    return new Response(hops > rounds ? "done" : `<a id="a" href="http://127.0.0.1:${target.port}/?hop=1">to the other site</a><script>setTimeout(() => document.getElementById("a").click(), 600)</script>`, { headers: html });
  },
});
const said = (name: string) => {
  const counts = new Map<string, number>();
  for (const value of seen) counts.set(value, (counts.get(value) ?? 0) + 1);
  const zero = seen.filter((value) => value.split("_")[2] === "0").length;
  console.log(`PROOF ordinary ${process.platform} ${name}: ${seen.length} pages, outerWidth 0 in ${zero}, focus events in ${seen.filter((value) => value.includes("focus", value.indexOf("events:"))).length}, values ${JSON.stringify([...counts].slice(0, 40))}`);
};
const starts = async (...more: ReadonlyArray<string>) => {
  const home = mkdtempSync(path.join(process.platform === "win32" ? homedir() : tmpdir(), "ordinary-"));
  const args = [`--user-data-dir=${home}`, "--no-first-run", "--no-default-browser-check", ...(process.platform === "linux" ? ["--no-sandbox"] : [])];
  const running = Bun.spawn([chrome, ...args, ...more], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  return { home, args, running, ends: async () => { running.kill(); await Promise.race([running.exited, Bun.sleep(5_000)]); await Bun.sleep(500); try { rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} } };
};

if (process.env["PART"]?.endsWith("other")) {
  const link = await starts(`http://localhost:${other.port}/`);
  for (const end = Date.now() + 150_000; seen.length < rounds && Date.now() < end; ) await Bun.sleep(200);
  said("link from another site");
  await link.ends();
  seen.length = 0;
  const outside = await starts("--new-window", "about:blank");
  await Bun.sleep(4_000);
  for (let round = 0; round < 24; round += 1) {
    Bun.spawn([chrome, ...outside.args, `http://127.0.0.1:${target.port}/`], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    await Bun.sleep(3_000);
  }
  said("address given by another program");
  await outside.ends();
  seen.length = 0;
  for (let round = 0; round < 12; round += 1) {
    const first = await starts(`http://127.0.0.1:${target.port}/`);
    for (const end = Date.now() + 15_000; seen.length <= round && Date.now() < end; ) await Bun.sleep(100);
    await first.ends();
  }
  said("first window of a new Chrome");
  process.exit(0);
}
seen.length = 0;
for (let launch = 0; launch < (many ? 5 : 1); launch += 1) {
const typed = await starts("--new-window", "chrome://newtab/");
await Bun.sleep(5_000);
const url = `127.0.0.1:${target.port}/`;
if (process.platform === "linux") {
  for (let round = 0; round < 16; round += 1) {
    await Bun.$`xdotool key ctrl+t`.nothrow().quiet();
    await Bun.sleep(700);
    await Bun.$`xdotool type --delay 15 ${url}`.nothrow().quiet();
    await Bun.$`xdotool key Return`.nothrow().quiet();
    await Bun.sleep(1_200);
  }
}
if (process.platform === "win32") {
  const file = path.join(import.meta.dir, "typed-many.ps1");
  writeFileSync(file, `$ErrorActionPreference = 'Stop'
$rule = [pscustomobject]@{ scheme = 'http'; hosts = @(); process = ${typed.running.pid} }
function Page-Of { 'another' }
. "$PSScriptRoot\\window.ps1"
$window = $null
for ($n = 0; $n -lt 40 -and -not $window; $n++) { $window = Chrome-Window; Start-Sleep -Milliseconds 500 }
if (-not $window) { 'no window'; exit 1 }
for ($i = 0; $i -lt 40; $i++) {
  try {
    if ($i -gt 0) { [Keys]::WithControl(84); Start-Sleep -Milliseconds 900 }
    Write-Into @{ window = $window } (Address-Of $window) "${url}?n=$i"
    [Keys]::Press(13)
    Start-Sleep -Milliseconds 1800
  } catch { "round $i $($_.Exception.Message)" }
}
`);
  const done = await Bun.$`powershell -NoProfile -ExecutionPolicy Bypass -File ${file}`.nothrow().quiet();
  console.log("POWERSHELL", done.exitCode, done.stdout.toString().slice(0, 900), done.stderr.toString().slice(0, 600));
}
if (process.platform === "darwin") {
  const script = `tell application "System Events"\nrepeat 16 times\nkeystroke "t" using command down\ndelay 0.7\nkeystroke "${url}"\ndelay 0.15\nkey code 36\ndelay 1.2\nend repeat\nend tell`;
  const done = await Bun.$`osascript -e ${script}`.nothrow().quiet();
  console.log("OSASCRIPT", done.exitCode, done.stderr.toString().slice(0, 200));
}
await typed.ends();
}
said("address typed on the keyboard");
target.stop(true);
other.stop(true);
process.exit(0);
