import path from "node:path";
import { requestLines, run, script, until } from "./harness.ts";
import { launch, shown, targets } from "./installed-targets.ts";
import { dataIn, entryArguments } from "./stdio-arguments.ts";

await script(async () => {
  if (process.env.CI !== "true") throw new Error("only on a disposable runner");
  const target = await targets[process.platform]?.(path.resolve(process.argv[2] ?? ""));
  if (target?.setup === undefined) throw new Error("no target");
  const setup = target.setup;
  const installed = await target.install();
  if (installed.exitCode !== 0) throw new Error(`install: ${shown(installed)}`);
  await launch(target);
  const seen: Record<string, number> = {};
  for (let round = 1; round <= 24; round += 1) {
    const loaded = round % 2 === 0;
    const held = [1, 2, 3].map(() => Bun.spawn([target.stdio, ...entryArguments(dataIn(process.env))], { stdin: "pipe", stdout: "pipe", stderr: "pipe" }));
    const texts = held.map(() => "");
    const errors = held.map((one) => new Response(one.stderr).text());
    held.forEach((one, index) => {
      void (async () => {
        for await (const chunk of one.stdout.pipeThrough(new TextDecoderStream())) texts[index] += chunk;
      })();
      void one.stdin.write(requestLines(["server/discover"]));
      void one.stdin.flush();
    });
    await until(async () => texts.every((text) => text.includes("\n")), 60_000, "The replies");
    const burners = loaded ? Array.from({ length: navigator.hardwareConcurrency * 2 }, () => Bun.spawn([process.execPath, "-e", "const end = Date.now() + 60_000; while (Date.now() < end);"], { stdio: ["ignore", "ignore", "ignore"] })) : [];
    await run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OwnMCP' -Name DisplayVersion -Value '0.0.1'"], { timeoutMs: 60_000 });
    const before = held.map((one) => one.exitCode);
    const updated = await run([setup, "/S", "/UPDATE", "/R", "/ARGS"], { timeoutMs: 300_000 });
    const ends = await Promise.all(held.map((one) => Promise.race([one.exited, Bun.sleep(30_000).then(() => "alive")])));
    for (const one of burners) one.kill();
    for (const end of ends) seen[`${loaded ? "loaded" : "idle"} ${end}`] = (seen[`${loaded ? "loaded" : "idle"} ${end}`] ?? 0) + 1;
    const said = (await Promise.all(errors)).map((text) => text.trim().slice(0, 200));
    console.log(`round ${round}, ${loaded ? "loaded" : "idle"}: before ${JSON.stringify(before)}, ${shown(updated)}, ends ${JSON.stringify(ends)}, whole lines ${JSON.stringify(texts.map((text) => text.endsWith("\n")))}, stderr ${JSON.stringify(said)}`);
    await until(async () => (await run([target.engine, "doctor"], { timeoutMs: 15_000 })).exitCode === 0, 120_000, "The engine after the update");
  }
  console.log(`folder left n/a, exits seen ${JSON.stringify(seen)}`);
});
