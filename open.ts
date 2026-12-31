import fs from "node:fs";
const file = "apps/engine/test/installed-update.ts";
const text = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const from = text.indexOf("    await click(target, feed, false);");
const last = text.indexOf("  });", text.indexOf("    await nothingOfThePerson(feed);", from));
if (from < 0 || last < 0) throw new Error("The rows are not where they were.");
const helper = `
const openDuring = async (target: Target, feed: ReturnType<typeof serve>, packaged: Digests | undefined, setup: string, label: string, beside: boolean) => {
  await again(target);
  feed.turn("stopped");
  const created = await kept(target, "create");
  const app = await start(target);
  const opened = await reaches("The engine", async () => (await processIds(target.engine)).length > 0, 2 * minute);
  await Bun.sleep(4_000);
  const engines = await processIds(target.engine);
  const engineLog = path.join(process.env["LOCALAPPDATA"] ?? "", "dev.ownmcp.desktop", "logs", "engine.log");
  const began = Date.now();
  const updating = Bun.spawn([setup, "/S", "/UPDATE", "/R", "/ARGS"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  const at: Record<string, number> = {};
  const seen = (name: string, gone: boolean) => { if (gone && at[name] === undefined) at[name] = Date.now() - began; };
  let asked = Date.now();
  while (Date.now() - began < 2 * minute && (updating.exitCode === null || engines.some(running) || running(app.pid)) && !(updating.exitCode !== null && Date.now() - began > (at["setup"] ?? 0) + 15_000)) {
    seen("app", app.exitCode !== null || app.signalCode !== null);
    seen("engine", !engines.some(running));
    seen("setup", updating.exitCode !== null);
    if (beside && Date.now() - asked > 500 && updating.exitCode === null) { asked = Date.now(); try { const called = assistant(target); setTimeout(() => called.end(), 500); } catch {} }
    await Bun.sleep(20);
  }
  seen("app", app.exitCode !== null); seen("engine", !engines.some(running)); seen("setup", updating.exitCode !== null);
  const old = fs.existsSync(engineLog) ? fs.readFileSync(engineLog, "utf8").trim().split("\\n").slice(-6) : [];
  await reaches("The start of the new version", () => successor() !== undefined, minute);
  await Bun.sleep(5_000);
  const open = await processIds(target.shell);
  const shells = open.flatMap((open) => versionsOf().filter(({ pid }) => pid === open).slice(-1));
  const left = engines.filter(running);
  const read = await readsBack(target);
  const files = fs.readdirSync(path.dirname(target.shell)).filter((name) => /^ownmcp-new$|\\.\\d+\\.old$|^ownmcp-put-back-\\d+\\.cmd$/u.test(name));
  const mixed = packaged === undefined ? [] : strangers(target, packaged);
  console.log(\`MEASURED \${label} \${beside ? "beside starts" : "alone"} \${JSON.stringify({ setupCode: updating.exitCode, appCode: app.exitCode, appSignal: app.signalCode, at, appPid: app.pid, engines, setupPid: updating.pid, shells, nowEngines: await processIds(target.engine), old })}\`);
  await row(\`\${label}, \${beside ? "beside starts" : "alone"}: the new version runs, its data is whole and no old engine is left\`, async () =>
    verdict(created.exitCode === 0 && opened && updating.exitCode === 0 && shells.length === 1 && shells[0]?.version === next && left.length === 0 && read.passed && files.length === 0 && mixed.length === 0, \`setup \${updating.exitCode}, shells \${JSON.stringify(shells)}, old engines \${JSON.stringify(left)}, data \${read.text}, files \${JSON.stringify(files)}, other files \${JSON.stringify(mixed)}\`));
  await kept(target, "remove");
};
`;
const rows = `    for (let round = 1; round <= 3; round += 1)
      for (const [label, folder] of [["today", process.env["TODAY"]], ["pass", process.env["PASS"]], ["try", process.env["TRY"]]] as const)
        for (const beside of [false, true]) {
          console.log(\`ROUND \${round}\`);
          const setups = fs.readdirSync(folder ?? "").filter((name) => name.endsWith("-setup.exe"));
          await openDuring(target, feed, packaged, path.join(folder ?? "", setups[0] ?? ""), label, beside);
        }
`;
const main = "if (import.meta.main)\n";
const head = text.slice(0, from);
if (head.split(main).length !== 2) throw new Error("The script starts elsewhere.");
fs.writeFileSync(file, head.replace(main, () => `${helper}\n${main}`) + rows + text.slice(last));
