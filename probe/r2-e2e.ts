import fs from "node:fs";
import path from "node:path";
import { buildLaunchers } from "../build.ts";
import { privateOnWindows } from "./configurator-fixture.ts";
import { buildEngine, type Environment, isolatedEnvironment, run, scratch, script, startDaemon } from "./harness.ts";
const T = "MARKER-7f3a9c";
const npmBin = process.env["PROBE_BIN"]!;
const say = (name: string, value: unknown) => console.log("RESULT", name, JSON.stringify(value));
const filesUnder = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []));
await script(async () => {
  const work = scratch("probe-e2e"); privateOnWindows(work);
  const bin = path.join(work, "Own MCP", "bin"); fs.mkdirSync(bin, { recursive: true });
  const engine = await buildEngine(bin); await buildLaunchers(bin);
  const home = path.join(work, "home dir"); fs.mkdirSync(home);
  const base = isolatedEnvironment();
  const env: Environment = { ...base, HOME: home, PATH: [npmBin, base["PATH"] ?? ""].join(path.delimiter) };
  const claude = path.join(home, ".claude.json"); const codex = path.join(home, ".codex", "config.toml");
  const reset = () => { fs.writeFileSync(claude, `{"mcpServers":{"other":{"command":"x","env":{"K":"${T}"}}}}`); fs.mkdirSync(path.dirname(codex), { recursive: true }); fs.writeFileSync(codex, `[mcp_servers.other]\ncommand = "x"\nenv = { K = "${T}" }\n`); };
  reset();
  const cli = async (...args: string[]) => { const r = await run([engine, "cli", ...args, "--json"], { env, cwd: work, timeoutMs: 90_000 }); const last = (r.stdout.trim() || r.stderr.trim()).split("\n").at(-1) ?? ""; let parsed: any; try { parsed = JSON.parse(last); } catch { parsed = { raw: `${r.stdout} ${r.stderr}`.slice(0, 400) }; } return { exit: r.exitCode, ms: Math.round(r.ms), parsed }; };
  const tag = ({ exit, parsed }: any) => `${exit} ${parsed.state ?? parsed.code ?? parsed.error?.code ?? parsed.meta?.code ?? JSON.stringify(parsed).slice(0, 260)}${parsed.withoutAccess ? " withoutAccess" : ""}`;
  const states = async () => Object.fromEntries((await cli("client", "list")).parsed.profiles.map((p: any) => [p.id, p.disconnected === true ? "closed" : "open"]));
  const daemon = await startDaemon(engine, env, work);
  const spawned = (args: string[]) => { const child = Bun.spawn([engine, "cli", ...args, "--json"], { env, cwd: work, stdin: "ignore", stdout: "pipe", stderr: "pipe" }); const answer = (async () => { const [o, e] = [await new Response(child.stdout).text(), await new Response(child.stderr).text()]; await child.exited; const last = (o.trim() || e.trim()).split("\n").at(-1) ?? ""; let parsed: any; try { parsed = JSON.parse(last); } catch { parsed = { raw: `${o} ${e}`.slice(0, 200) }; } return tag({ exit: child.exitCode, parsed }); })(); return { child, answer }; };
  const entry = (id: string) => fs.readFileSync(id === "claude-code" ? claude : codex, "utf8").includes("ownmcp-stdio");
  say("plain", { claude: tag(await cli("client", "connect", "--client", "claude-code")), codex: tag(await cli("client", "connect", "--client", "codex-cli")), files: [entry("claude-code"), entry("codex-cli")] });
  const ids = ["claude-code", "codex-cli"];
  for (const cancel of [true, false]) for (const id of ids) for (let wait = 0; wait <= 900; wait += cancel ? 60 : 90) {
    await cli("client", "undo", "--client", id); reset();
    const c = spawned(["client", "connect", "--client", id]); await Bun.sleep(wait);
    const undoing = cli("client", "undo", "--client", id); if (cancel) c.child.kill("SIGINT");
    const undone = await undoing; const right = await states(); const answer = await c.answer; await Bun.sleep(1500);
    const later = await states(); const file = entry(id); const again = await cli("client", "connect", "--client", id);
    const wrong = right[id] !== "closed" || later[id] !== "closed" || (file && !cancel && !answer.includes("withoutAccess")) || (await states())[id] !== "open";
    say(`${wrong ? "WRONG" : "ok"} single ${id} cancel=${cancel} ${wait}`, { undone: tag(undone), connect: answer, right: right[id], later: later[id], entry: file, again: tag(again) });
  }
  for (const [one, two] of [["codex-cli", "claude-code"], ["claude-code", "codex-cli"]] as const) for (const cancel of [true, false]) for (const wait of [50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 800]) {
    for (const id of ids) await cli("client", "undo", "--client", id); reset();
    const first = spawned(["client", "connect", "--client", one]); await Bun.sleep(40); const second = spawned(["client", "connect", "--client", two]); await Bun.sleep(wait);
    const undoing = cli("client", "undo", "--client", two); if (cancel) second.child.kill("SIGINT");
    const undone = await undoing; const right = await states(); const answers = [await first.answer, await second.answer]; await Bun.sleep(2000);
    const later = await states(); const file = entry(two); const again = await cli("client", "connect", "--client", two);
    const wrong = right[two] !== "closed" || later[two] !== "closed" || (file && !cancel && !answers[1]!.includes("withoutAccess")) || !answers[0]!.startsWith("0 applied") || (await states())[two] !== "open";
    say(`${wrong ? "WRONG" : "ok"} queued ${two} behind ${one} cancel=${cancel} ${wait}`, { undone: tag(undone), answers, right: right[two], later: later[two], entry: file, again: tag(again) });
  }
  for (const wait of [0, 50, 100, 150, 200, 250, 300, 400, 500, 700]) {
    for (const id of ids) await cli("client", "undo", "--client", id, "--others", "true"); reset();
    await cli("client", "connect", "--client", "claude-code", "--profile", "shared", "--others", "true");
    const c = spawned(["client", "connect", "--client", "codex-cli", "--profile", "shared"]); await Bun.sleep(wait);
    const undone = await cli("client", "undo", "--client", "claude-code"); const right = await states(); const answer = await c.answer; await Bun.sleep(1000);
    const later = await states();
    const refused = !tag(undone).startsWith("0"); if (refused) say("refused", undone.parsed);
    say(`${!refused && later["shared"] !== "closed" ? "WRONG" : "ok"} shared ${wait}`, { undone: tag(undone), connect: answer, right: right["shared"], later: later["shared"], claudeEntry: entry("claude-code"), codexEntry: entry("codex-cli") });
  }
  for (const id of ids) { await cli("client", "undo", "--client", id, "--others", "true"); } reset();
  for (const id of ids) say(`change of profile ${id}`, { a: tag(await cli("client", "connect", "--client", id, "--profile", "one")), b: tag(await cli("client", "connect", "--client", id, "--profile", "two")), has: fs.readFileSync(id === "claude-code" ? claude : codex, "utf8").match(/--client-profile", ?\n? *"[a-z]+/gu), u: tag(await cli("client", "undo", "--client", id)), entry: entry(id) });
  await daemon.stop();
  say("marker", filesUnder(work).filter((f) => f !== claude && f !== codex && fs.statSync(f).size < 50_000_000 && fs.readFileSync(f).includes(T)).map((f) => path.relative(work, f)));
});
