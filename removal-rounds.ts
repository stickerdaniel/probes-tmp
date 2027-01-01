import fs from "node:fs";
import path from "node:path";
import { requestLines, run, script } from "./harness.ts";
import { launch, shown, targets } from "./installed-targets.ts";
import { dataIn, entryArguments } from "./stdio-arguments.ts";

await script(async () => {
  if (process.env.CI !== "true") throw new Error("only on a disposable runner");
  const target = await targets[process.platform]?.(path.resolve(process.argv[2] ?? ""));
  if (target === undefined) throw new Error("no target");
  const folder = path.dirname(target.shell);
  let left = 0;
  const rounds = 16;
  for (let round = 1; round <= rounds; round += 1) {
    const loaded = round % 2 === 0;
    const installed = await target.install();
    if (installed.exitCode !== 0) throw new Error(`install: ${shown(installed)}`);
    await launch(target);
    fs.copyFileSync(target.stdio, target.command);
    const held = [[target.stdio, ...entryArguments(dataIn(process.env))], [target.stdio, ...entryArguments(dataIn(process.env))], [target.command, ...entryArguments(dataIn(process.env))]].map((words) => Bun.spawn(words, { stdin: "pipe", stdout: "pipe", stderr: "ignore" }));
    for (const one of held) {
      void one.stdin.write(requestLines(["server/discover"]));
      void one.stdin.flush();
      await one.stdout.getReader().read();
    }
    const frozen = await run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", `Add-Type -Namespace W -Name N -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);'; $parents = @(${held.map((one) => one.pid).join(",")}); Get-CimInstance Win32_Process -Filter "Name = 'ownmcp-engine.exe'" | Where-Object { $parents -contains $_.ParentProcessId } | ForEach-Object { [W.N]::NtSuspendProcess([Diagnostics.Process]::GetProcessById($_.ProcessId).Handle) }`], { timeoutMs: 60_000 });
    const burners = loaded ? Array.from({ length: navigator.hardwareConcurrency * 2 }, () => Bun.spawn([process.execPath, "-e", "const end = Date.now() + 60_000; while (Date.now() < end);"], { stdio: ["ignore", "ignore", "ignore"] })) : [];
    const ran = held.map((one) => one.exitCode === null && one.signalCode === null);
    const from = performance.now();
    const removed = await target.remove();
    const took = Math.round(performance.now() - from);
    const files = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
    const gone = !fs.existsSync(folder);
    if (!gone) left += 1;
    for (const one of burners) one.kill();
    const ends = held.map((one) => one.exitCode);
    console.log(`round ${round}, ${loaded ? "loaded" : "idle"}: held before ${JSON.stringify(ran)}, suspended ${JSON.stringify(frozen.stdout.trim().split(/\s+/))} ${frozen.stderr.slice(0, 200)}, ${shown(removed)}, ${took} ms, folder gone ${gone}, left ${JSON.stringify(files)}, ends ${JSON.stringify(ends)}`);
    for (const one of held) one.kill();
    if (!gone) break;
  }
  console.log(`folder left ${left} times, at most ${rounds} rounds`);
});
