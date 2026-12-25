import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { closeWindow, consoleWindows, startBare, topWindows } from "./win.ts";
import { processes } from "./jobs.ts";
const [part = "", label = "", tree = "", programs = "", tools = ""] = process.argv.slice(2);
const { requestLines } = await import(path.join(tree, "apps/engine/test/harness.ts"));
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const place = path.join(process.env["LOCALAPPDATA"] ?? "", "OwnMCP");
const temp = process.env["RUNNER_TEMP"] ?? "";
const ways = path.join(process.env["TEMP"] ?? temp, "probe-ways.txt");
const stdio = [path.join(programs, "ownmcp-stdio.exe"), ...stdioIn(process.env).slice(1)];
const command = [path.join(programs, "ownmcp.exe"), "status", "show"];
const say = (what: string, value: unknown) => console.log(`SURVIVE ${label} | ${what} | ${typeof value === "string" ? value : JSON.stringify(value)}`);
const tool = (name: RegExp) => path.join(tools, readdirSync(tools, { recursive: true, encoding: "utf8" }).find((file) => name.test(file)) ?? "missing");
const real = "ownmcp-desktop-real.exe";
const appPids = () => processes().filter(({ image }) => image === real).map(({ pid }) => pid);
const close = async () => { for (const image of ["ownmcp-desktop.exe", real, "ownmcp-engine.exe", "ownmcp-stdio.exe", "ownmcp.exe"]) Bun.spawnSync(["taskkill", "/F", "/T", "/IM", image], { timeout: 10_000 }); await Bun.sleep(2_000); rmSync(ways, { force: true }); };
const hold = (ms: number) => { rmSync(path.join(place, "probe-once"), { force: true }); writeFileSync(path.join(place, "probe-delay"), String(ms)); };
const taken = () => (existsSync(ways) ? readFileSync(ways, "utf8").trim().split("\n") : ["the way was not recorded"]);
if (!existsSync(path.join(place, real))) { renameSync(path.join(place, "ownmcp-desktop.exe"), path.join(place, real)); copyFileSync(path.join(temp, "delayed-app.exe"), path.join(place, "ownmcp-desktop.exe")); }
const each = async (stream: ReadableStream<Uint8Array>, line: (text: string) => void) => { let rest = ""; const decoder = new TextDecoder(); for await (const chunk of stream) { rest += decoder.decode(chunk, { stream: true }); const all = rest.split("\n"); rest = all.pop() ?? ""; for (const one of all) if (one.trim() !== "") line(one); } };
const watched = () => {
  const from = Date.now();
  const known = new Set(topWindows().map(({ window }) => window));
  const starts: { readonly at: string; readonly pid: number }[] = [];
  const windows = new Set<string>();
  let on = true;
  void (async () => { for (; on; await Bun.sleep(400)) { for (const pid of appPids()) if (!starts.some((start) => start.pid === pid)) starts.push({ at: `${((Date.now() - from) / 1000).toFixed(1)} s`, pid }); for (const { window, type, title } of topWindows()) if (!known.has(window)) windows.add(`${type} "${title}"`); } })();
  return { starts, windows, end: () => { on = false; } };
};

if (part === "codex") {
  const codex = tool(/[\\/]codex\.exe$/iu);
  const session = async (home: string) => {
    mkdirSync(home, { recursive: true });
    const base = `model = "gpt-5.5"\nmodel_provider = "standin"\n[model_providers.standin]\nname = "standin"\nbase_url = "http://127.0.0.1:9/v1"\nenv_key = "STAND_IN_KEY"\nwire_api = "responses"\n`;
    writeFileSync(path.join(home, "config.toml"), `${base}[mcp_servers.ownmcp]\ncommand = ${JSON.stringify(stdio[0])}\nargs = ${JSON.stringify(stdio.slice(1))}\n`);
    const from = Date.now();
    const child = Bun.spawn([codex, "app-server"], { cwd: home, env: { ...process.env, CODEX_HOME: home, STAND_IN_KEY: "none" }, stdin: "pipe", stdout: "pipe", stderr: "ignore" });
    const states: string[] = [];
    let thread = "";
    void each(child.stdout, (line) => { try { const message = JSON.parse(line); if (message.id === 2) thread = message.result?.thread?.id ?? ""; if (message.method === "mcpServer/startupStatus/updated") states.push(`${((Date.now() - from) / 1000).toFixed(1)} s ${message.params.status}${message.params.error ? ` ${String(message.params.error).slice(0, 100)}` : ""}`); } catch {} });
    const send = (message: object) => { void child.stdin.write(`${JSON.stringify(message)}\n`); void child.stdin.flush(); };
    send({ id: 1, method: "initialize", params: { clientInfo: { name: "probe", title: "probe", version: "1" }, capabilities: { experimentalApi: true } } });
    await Bun.sleep(1_000);
    send({ method: "initialized" });
    send({ id: 2, method: "thread/start", params: { cwd: home, approvalPolicy: "never", sandbox: "read-only" } });
    for (const until = Date.now() + 36_000; Date.now() < until && !states.some((state) => /ready|failed/u.test(state)); ) await Bun.sleep(100);
    return { child, states, leave: async () => { writeFileSync(path.join(home, "config.toml"), base); send({ id: 3, method: "config/mcpServer/reload", params: null }); await Bun.sleep(1_500); send({ id: 4, method: "thread/unsubscribe", params: { threadId: thread } }); await Bun.sleep(5_000); } };
  };
  for (const seconds of [0, 12, 18]) for (const round of [1, 2]) {
    await close();
    hold(seconds * 1000);
    const home = path.join(temp, `survive-codex-${label}`);
    const what = `Codex, first start of the app ${seconds} s late, round ${round}`;
    const watch = watched();
    const first = await session(home);
    await Bun.sleep(1_000);
    const before = appPids();
    say(`${what}: states`, first.states);
    say(`${what}: every start of the app`, watch.starts);
    say(`${what}: new windows`, [...watch.windows]);
    watch.end();
    await first.leave();
    say(`${what}: app after Codex ended the server, Codex ${first.child.exitCode === null ? "runs" : "is gone"}`, { before, after: appPids() });
    first.child.kill("SIGKILL");
    await Bun.sleep(2_500);
    say(`${what}: app after Codex was killed`, { before, after: appPids() });
    const second = await session(home);
    say(`${what}: next Codex`, { states: second.states, app: appPids() });
    second.child.kill("SIGKILL");
    say(`${what}: ways`, taken());
  }
}
if (part === "claude") {
  const claude = tool(/claude-code-win32-x64[\\/].*claude\.exe$|claude-code-win32-x64[\\/]claude\.exe$/iu);
  const calls = path.join(temp, `claude-${label}.log`);
  writeFileSync(calls, "");
  const port = 18600 + (label.length % 50);
  const model = Bun.spawn([process.execPath, path.join(import.meta.dir, "model-stand-in.mjs"), String(port), calls], { stdout: "ignore", stderr: "ignore" });
  const key = "sk-ant-stand-in-00000000000000000000";
  const home = path.join(temp, `survive-claude-${label}`);
  const work = path.join(home, "work");
  mkdirSync(work, { recursive: true });
  const slashed = work.replaceAll("\\", "/");
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ hasCompletedOnboarding: true, theme: "dark", customApiKeyResponses: { approved: [key.slice(-20)], rejected: [] }, projects: { [work]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true }, [slashed]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } }, mcpServers: { ownmcp: { type: "stdio", command: stdio[0], args: stdio.slice(1) } } }));
  const own = { CLAUDE_CONFIG_DIR: home, ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`, ANTHROPIC_API_KEY: key, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  const session = async (seconds: number) => {
    const from = Date.now();
    const seen: string[] = [];
    const child = Bun.spawn([claude, "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--model", "claude-sonnet-5-5"], { cwd: work, env: { ...process.env, ...own }, stdin: "pipe", stdout: "pipe", stderr: "ignore" });
    void each(child.stdout, (line) => { try { const message = JSON.parse(line); if (message.subtype === "init") { const state = `${message.mcp_servers?.[0]?.status}, tools ${message.tools.filter((name: string) => name.startsWith("mcp__ownmcp")).length}`; if (!seen.at(-1)?.endsWith(state)) seen.push(`${((Date.now() - from) / 1000).toFixed(1)} s ${state}`); } } catch {} });
    for (let at = 0; at <= seconds; at += 3) setTimeout(() => { try { void child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: `at ${at}` } })}\n`); void child.stdin.flush(); } catch {} }, at * 1000);
    await Bun.sleep(seconds * 1000 + 1_500);
    return { child, seen };
  };
  for (const seconds of [12, 18]) {
    await close();
    hold(seconds * 1000);
    const watch = watched();
    const first = await session(seconds + 9);
    const before = appPids();
    say(`Claude Code, first start ${seconds} s late: states`, first.seen);
    say(`Claude Code, first start ${seconds} s late: every start of the app`, watch.starts);
    say(`Claude Code, first start ${seconds} s late: new windows`, [...watch.windows]);
    watch.end();
    first.child.kill("SIGKILL");
    await Bun.sleep(3_000);
    const after = appPids();
    const second = await session(6);
    say(`Claude Code, first start ${seconds} s late: after Claude Code was killed, then the next one`, { before, after, next: second.seen, app: appPids() });
    second.child.kill("SIGKILL");
    say(`Claude Code, first start ${seconds} s late: ways`, taken());
  }
  for (const seconds of [0, 12]) {
    await close();
    hold(seconds * 1000);
    const script = path.join(temp, `claude-${label}.cmd`);
    writeFileSync(script, `@cd /d "${work}"\r\n${Object.entries(own).map(([name, value]) => `@set "${name}=${value}"`).join("\r\n")}\r\n@"${claude}"\r\n`);
    const known = new Set(consoleWindows().map((seen) => seen.split(" ")[0]));
    startBare("C:\\Windows\\System32\\cmd.exe", [], 0x10, false, `cmd.exe /k ${script}`);
    await Bun.sleep(seconds * 1000 + 10_000);
    const opened = consoleWindows().filter((seen) => !known.has(seen.split(" ")[0]));
    const before = appPids();
    const running = processes().filter(({ image }) => /^(claude|ownmcp-stdio)/iu.test(image)).map(({ image }) => image);
    for (const seen of opened) closeWindow(seen);
    await Bun.sleep(5_000);
    const now = processes();
    say(`Claude Code in a terminal window, first start ${seconds} s late`, { windows: opened, running, app: before, afterClose: { windows: consoleWindows().filter((seen) => !known.has(seen.split(" ")[0])).length, claude: now.filter(({ image }) => /^claude/iu.test(image)).length, stdio: now.filter(({ image }) => image === "ownmcp-stdio.exe").length, app: appPids() } });
    say(`Claude Code in a terminal window, first start ${seconds} s late: ways`, taken());
  }
  model.kill();
}
if (part === "plain") {
  const ran = async (what: string) => {
    for (const [name, line, input] of [["ownmcp status show", command, undefined], ["ownmcp-stdio", stdio, requestLines(["server/discover"], ["tools/call", { name: "ownmcp_status_show", arguments: {} }])]] as const) {
      await close();
      hold(0);
      const explorers = processes().filter(({ image }) => image === "explorer.exe").length;
      const from = performance.now();
      const child = Bun.spawn([...line], { stdin: input === undefined ? "ignore" : "pipe", stdout: "pipe", stderr: "pipe" });
      if (input !== undefined && typeof child.stdin === "object") { void child.stdin.write(input); void child.stdin.flush(); }
      let text = "";
      const read = (async () => { for await (const chunk of child.stdout.pipeThrough(new TextDecoderStream())) { text += chunk; if (text.includes('"id":2') && typeof child.stdin === "object") void child.stdin.end(); } })();
      const code = await Promise.race([child.exited, Bun.sleep(40_000).then(() => "runs after 40 s")]);
      const ms = Math.round(performance.now() - from);
      child.kill();
      await read;
      const all = processes();
      const app = all.find(({ image }) => image === "ownmcp-desktop.exe" || image === real);
      say(`${what}, ${name}`, { exit: code, ms, answered: text.length > 0, stderr: (await child.stderr.text()).slice(0, 200), apps: appPids().length, parent: all.find(({ pid }) => pid === app?.parent)?.image ?? "gone", explorers: [explorers, all.filter(({ image }) => image === "explorer.exe").length], ways: taken() });
    }
  };
  if (process.env["PROBE_SESSION"] === "0") { await ran("session 0 without a desktop"); process.exit(0); }
  await ran("Explorer runs");
  const times: number[] = [];
  for (let round = 0; round < 5; round += 1) { await close(); hold(0); const from = performance.now(); const done = Bun.spawnSync(command, { timeout: 45_000 }); times.push(done.exitCode === 0 ? Math.round(performance.now() - from) : -1); }
  say("time to the first answer, 5 starts, ms", times);
  const twice: string[] = [];
  for (let round = 0; round < 5; round += 1) { await close(); hold(0); const both = [0, 1].map(() => Bun.spawn(command, { stdout: "ignore", stderr: "ignore" })); const codes = await Promise.all(both.map((child) => child.exited)); await Bun.sleep(3_000); twice.push(`exits ${codes}, apps ${appPids().length}`); }
  say("two starts at once, 5 rounds", twice);
  await close();
  const task = path.join(temp, `session0-${label}.cmd`);
  const output = path.join(temp, `session0-${label}.txt`);
  writeFileSync(task, `@set PROBE_SESSION=0\r\n@set "RUNNER_TEMP=${temp}"\r\n@"${process.execPath}" "${path.join(import.meta.dir, "survive.ts")}" plain ${label} "${tree}" "${programs}" > "${output}" 2>&1\r\n`);
  Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", `$a = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c ${task}'; $p = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType S4U -RunLevel Highest; Register-ScheduledTask -TaskName probe0 -Action $a -Principal $p -Force | Out-Null; Start-ScheduledTask probe0; $n = 0; do { Start-Sleep 2; $n += 2 } while ((Get-ScheduledTask probe0).State -eq 'Running' -and $n -lt 130); Unregister-ScheduledTask probe0 -Confirm:$false`], { timeout: 150_000 });
  console.log(existsSync(output) ? readFileSync(output, "utf8").trim() : `SURVIVE ${label} | session 0 without a desktop | the task wrote nothing`);
  if (process.env["PROBE_KEEP"] === "1") { await close(); process.exit(0); }
  Bun.spawnSync(["reg.exe", "add", "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon", "/v", "AutoRestartShell", "/t", "REG_DWORD", "/d", "0", "/f"]);
  Bun.spawnSync(["taskkill", "/F", "/IM", "explorer.exe"]);
  await Bun.sleep(3_000);
  await ran("Explorer ended");
  Bun.spawn(["explorer.exe"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();
  await Bun.sleep(5_000);
}
await close();
appendFileSync(path.join(temp, "survive-done.txt"), `${part} ${label}\n`);
process.exit(0);
