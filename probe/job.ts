import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { familyOfApp, inJob, processes, shellPid, tokenOf, underCodexJob } from "./jobs.ts";
import { topWindows } from "./win.ts";
const [label = "", tree = "", programs = "", codexRoot = ""] = process.argv.slice(2);
const { requestLines } = await import(path.join(tree, "apps/engine/test/harness.ts"));
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const installed = path.join(process.env["LOCALAPPDATA"] ?? "", "OwnMCP");
const ways = path.join(process.env["RUNNER_TEMP"] ?? "", `ways-${label}.txt`);
process.env["PROBE_WAY"] = ways;
const say = (what: string, value: unknown) => console.log(`JOB ${label} | ${what} | ${typeof value === "string" ? value : JSON.stringify(value)}`);
const stop = async () => { for (const image of ["ownmcp-desktop.exe", "ownmcp-engine.exe", "ownmcp-stdio.exe", "ownmcp.exe"]) Bun.spawnSync(["taskkill", "/F", "/T", "/IM", image]); await Bun.sleep(2_000); };
const counted = (names: readonly string[]) => Object.fromEntries(Object.entries(Object.groupBy(names, (name) => name)).map(([name, all]) => [name, all?.length]));
const apps = () => processes().filter(({ image }) => image === "ownmcp-desktop.exe").length;
const command = [path.join(programs, "ownmcp.exe"), "status", "show"];
const stdio = [path.join(programs, "ownmcp-stdio.exe"), ...stdioIn(process.env).slice(1)];
const quoted = (line: readonly string[]) => line.map((word) => `"${word}"`).join(" ");
const left = (before: ReturnType<typeof processes>) => { const now = new Set(processes().map(({ pid, image }) => `${pid} ${image}`)); return counted(before.filter(({ pid, image }) => now.has(`${pid} ${image}`)).map(({ image }) => image)); };

Bun.serve({ hostname: "127.0.0.1", port: 8787, fetch: () => new Response("<!doctype html><title>Sign in</title><h1>Sign in</h1>", { headers: { "content-type": "text/html" } }) });
const lines = readFileSync(path.join(installed, "guides", "local.txt"), "utf8").split(/\r?\n/u).flatMap((line) => (/^ {4}\S/u.test(line) ? [line.trim()] : []));
const connect = [...lines.filter((line) => line.startsWith("Set-Alias ")), ...lines.filter((line) => !/^(Set-Alias|alias) /u.test(line)).slice(1, 2).map((line) => line.replaceAll("linkedin", "fixture-site"))];
const openChrome = async () => {
  const asked = Bun.spawn(["powershell.exe", "-NoProfile", "-Command", connect.join("\n")], { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  for (const until = Date.now() + 40_000; Date.now() < until; await Bun.sleep(1_000)) if (familyOfApp(processes()).some(({ image }) => image === "chrome.exe")) { await Bun.sleep(3_000); return "open"; }
  asked.kill();
  return `none: ${(await asked.stdout.text()).slice(0, 300)} ${(await asked.stderr.text()).slice(0, 300)}`;
};

const shell = shellPid();
const all = processes();
say("explorer", { window: shell !== undefined, image: all.find(({ pid }) => pid === shell)?.image, token: shell === undefined ? undefined : tokenOf(shell), inAnyJob: shell === undefined ? undefined : inJob(shell, 0n) });
say("this caller", { token: tokenOf(process.pid), inAnyJob: inJob(process.pid, 0n) });

for (const [program, line] of [["ownmcp-stdio", stdio], ["ownmcp status show", command]] as const) {
  for (const end of ["job.terminate(), parent alive", "last handle of the job closed"]) {
    await stop();
    const known = new Set(topWindows().map(({ window }) => window));
    const windows = new Map<string, string>();
    const child = underCodexJob(quoted(line));
    if (program === "ownmcp-stdio") child.write(requestLines(["server/discover"], ["tools/call", { name: "ownmcp_status_show", arguments: {} }]));
    for (const until = Date.now() + 10_000; Date.now() < until; await Bun.sleep(10)) for (const seen of topWindows()) if (!known.has(seen.window)) windows.set(seen.window, `${seen.pid} ${seen.type} "${seen.title}"`);
    const text = child.output();
    const chrome = program === "ownmcp-stdio" ? await openChrome() : "not asked";
    const family = familyOfApp(processes());
    const names = new Map(processes().map(({ pid, image }) => [String(pid), image]));
    say(`${program}, ${end}: before`, { program: child.code(), answered: program === "ownmcp-stdio" ? text.includes('"id":2') : text.length > 0, chrome, inJob: counted(family.map(({ pid, image }) => `${image}: ${inJob(pid, child.job)}`)) });
    const app = family.find(({ image }) => image === "ownmcp-desktop.exe");
    if (app !== undefined) say(`${program}, ${end}: app`, { parent: processes().find(({ pid }) => pid === app.parent)?.image ?? "gone", token: tokenOf(app.pid), line: Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter "ProcessId=${app.pid}").CommandLine`]).stdout.toString().trim() });
    say(`${program}, ${end}: new windows during the start`, [...windows.values()].map((seen) => `${names.get(seen.split(" ")[0] ?? "") ?? "gone"} ${seen.split(" ").slice(1).join(" ")}`));
    if (end.startsWith("job.terminate")) child.terminateJob();
    else child.closeJob();
    await Bun.sleep(4_000);
    say(`${program}, ${end}: left`, left(family));
    if (end.startsWith("job.terminate")) child.closeJob();
  }
}

const took: number[] = [];
for (let round = 0; round < 5; round += 1) {
  await stop();
  const at = performance.now();
  const ran = Bun.spawnSync(command);
  took.push(ran.exitCode === 0 ? Math.round(performance.now() - at) : -1);
}
say("time to the first answer, 5 starts, ms", took);
const twice: string[] = [];
for (let round = 0; round < 5; round += 1) {
  await stop();
  const both = [Bun.spawn(command, { stdout: "pipe", stderr: "ignore" }), Bun.spawn(command, { stdout: "pipe", stderr: "ignore" })];
  const codes = await Promise.all(both.map((child) => child.exited));
  await Bun.sleep(4_000);
  twice.push(`exits ${codes}, apps ${apps()}`);
}
say("two starts at the same time, 5 rounds", twice);

if (codexRoot !== "") {
  const found = readdirSync(codexRoot, { recursive: true, encoding: "utf8" }).find((file) => /[\\/]codex\.exe$/u.test(file));
  const codex = path.join(codexRoot, found ?? "codex.exe");
  const home = path.join(codexRoot, `home-${label}`);
  mkdirSync(home, { recursive: true });
  const base = `model = "gpt-5.5"\nmodel_provider = "standin"\n[model_providers.standin]\nname = "standin"\nbase_url = "http://127.0.0.1:9/v1"\nenv_key = "STAND_IN_KEY"\nwire_api = "responses"\n`;
  const server = `[mcp_servers.ownmcp]\ncommand = ${JSON.stringify(stdio[0])}\nargs = ${JSON.stringify(stdio.slice(1))}\n`;
  say("codex", Bun.spawnSync([codex, "--version"]).stdout.toString().trim());
  for (const end of ["the server is taken out, Codex runs on", "its input ends", "it is killed"]) {
    await stop();
    writeFileSync(path.join(home, "config.toml"), `${base}${server}`);
    const child = Bun.spawn([codex, "app-server"], { env: { ...process.env, CODEX_HOME: home, STAND_IN_KEY: "none" }, cwd: codexRoot, stdin: "pipe", stdout: "pipe", stderr: "ignore" });
    let text = "";
    void (async () => { for await (const chunk of child.stdout) text += new TextDecoder().decode(chunk); })();
    const send = (message: object) => { void child.stdin.write(`${JSON.stringify(message)}\n`); void child.stdin.flush(); };
    send({ id: 1, method: "initialize", params: { clientInfo: { name: "probe", title: "probe", version: "1" }, capabilities: { experimentalApi: true } } });
    await Bun.sleep(1_500);
    send({ method: "initialized" });
    send({ id: 2, method: "thread/start", params: { cwd: codexRoot, approvalPolicy: "never", sandbox: "read-only" } });
    await Bun.sleep(14_000);
    const states = text.split("\n").filter((line) => line.includes("startupStatus")).map((line) => { const { params } = JSON.parse(line); return `${params.status}${params.error ? ` ${params.error}` : ""}`; });
    const family = familyOfApp(processes());
    say(`real Codex, ${end}: before`, { server: states, processes: counted(family.map(({ image }) => image)) });
    if (end.startsWith("the server")) {
      writeFileSync(path.join(home, "config.toml"), base);
      send({ id: 3, method: "config/mcpServer/reload", params: null });
      await Bun.sleep(2_000);
      const { result } = JSON.parse(text.split("\n").find((line) => line.startsWith('{"id":2')) ?? "{}");
      send({ id: 4, method: "thread/unsubscribe", params: { threadId: result?.thread?.id } });
      await Bun.sleep(6_000);
      say(`real Codex, ${end}: replies`, text.split("\n").filter((line) => /^\{"id":[34]/u.test(line)).map((line) => line.slice(0, 200)));
    } else if (end === "it is killed") child.kill("SIGKILL");
    else void child.stdin.end();
    const ended = await Promise.race([child.exited, Bun.sleep(8_000).then(() => "still runs")]);
    await Bun.sleep(3_000);
    say(`real Codex, ${end}: left`, { codex: ended, processes: left(family) });
    child.kill("SIGKILL");
  }
}
if (existsSync(ways)) say("the way each start took", counted(readFileSync(ways, "utf8").trim().split("\n").map((line) => line.replace(/after \d+ ms/u, "").trim())));
if (existsSync(ways)) say("time of the start itself, ms", readFileSync(ways, "utf8").match(/after \d+/gu)?.map((one) => Number(one.slice(6))));
rmSync(ways, { force: true });
await stop();
process.exit(0);
