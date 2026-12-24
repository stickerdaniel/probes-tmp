import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const [source = "", way = "auto", out = ""] = process.argv.slice(2);
const here = import.meta.dir;
const windows = process.platform === "win32";
const integration = "fixture-site";
mkdirSync(out, { recursive: true });

const { startSite } = await import(path.join(source, "fixtures/site/harness.ts"));
const { closeWindowsOf } = await import(path.join(source, `packages/browser/test/user-windows-${windows ? "win32" : "linux"}.ts`));

const begun = Date.now();
const since = (t: number) => ((t - begun) / 1000).toFixed(2);
const note = (text: string) => {
  const line = `[${since(Date.now())}] ${text}`;
  console.log(line);
  appendFileSync(path.join(out, "timeline.txt"), `${line}\n`);
};
const facts: Record<string, unknown> = { way, platform: process.platform };
const fact = (name: string, value: unknown) => {
  facts[name] = value;
  note(`FACT ${name} = ${JSON.stringify(value)}`);
  writeFileSync(path.join(out, "facts.json"), JSON.stringify(facts, null, 2));
};

const local = process.env["LOCALAPPDATA"] ?? "";
const place = windows ? path.join(local, "OwnMCP") : "/usr/lib/ownmcp";
const dataFolders = windows ? [path.join(local, "dev.ownmcp.desktop"), path.join(process.env["APPDATA"] ?? "", "dev.ownmcp.desktop")] : [path.join(homedir(), ".local/share/dev.ownmcp.desktop")];
const claudeFile = path.join(homedir(), ".claude.json");

const registryPath = () => Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"]).stdout.toString().trim();
const terminalEnv = () => {
  const known = windows
    ? /^(ALLUSERSPROFILE|APPDATA|CommonProgram.*|COMPUTERNAME|ComSpec|DriverData|HOMEDRIVE|HOMEPATH|LOCALAPPDATA|LOGONSERVER|NUMBER_OF_PROCESSORS|OS|PATHEXT|PROCESSOR_.*|PSModuleAnalysisCachePath|ProgramData|ProgramFiles.*|ProgramW6432|PUBLIC|SESSIONNAME|SystemDrive|SystemRoot|TEMP|TMP|USERDOMAIN.*|USERNAME|USERPROFILE|windir)$/iu
    : /^(HOME|USER|LOGNAME|LANG|LC_.*|DISPLAY|XAUTHORITY|DBUS_SESSION_BUS_ADDRESS|XDG_RUNTIME_DIR|XDG_DATA_DIRS|XDG_SESSION_TYPE|GNOME_KEYRING_CONTROL)$/u;
  const kept = Object.entries(process.env).filter(([name]) => known.test(name));
  return { ...Object.fromEntries(kept), PATH: windows ? registryPath() : "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin" } as Record<string, string>;
};

let count = 0;
type Typed = { readonly line: string; readonly out: string; readonly err: string; readonly code: number | null; readonly ms: number; readonly at: number };
const told = (label: string, ran: Typed) => {
  writeFileSync(path.join(out, `${label}.txt`), `$ ${ran.line}\n[at ${since(ran.at)} s, exit ${ran.code}, ${ran.ms} ms]\n--- output\n${ran.out}\n--- error output\n${ran.err}\n`);
  note(`DONE ${label}: exit ${ran.code}, ${ran.ms} ms\n${ran.out}${ran.err === "" ? "" : `\n(error output)\n${ran.err}`}`);
  return ran;
};
const typed = async (name: string, line: string, preparation: ReadonlyArray<string> = [], timeout = 180_000): Promise<Typed> => {
  count += 1;
  const label = `${String(count).padStart(2, "0")}-${name}`;
  const env = terminalEnv();
  const at = Date.now();
  note(`TYPE ${label}: ${line}`);
  const [outFile, errFile] = [path.join(out, `${label}.stdout`), path.join(out, `${label}.stderr`)];
  if (windows) {
    const child = Bun.spawn(["powershell.exe", "-NoProfile", "-Command", `${[...preparation, line].join("\n")}\nexit $LASTEXITCODE`], { env, cwd: homedir(), stdin: "ignore", stdout: Bun.file(outFile), stderr: Bun.file(errFile), timeout });
    const code = await child.exited;
    return told(label, { line: [...preparation, line].join("\n$ "), out: readFileSync(outFile, "utf8"), err: readFileSync(errFile, "utf8"), code, ms: Date.now() - at, at });
  }
  const child = Bun.spawn(["script", "-qefc", 'bash -ic "$TYPED"', "/dev/null"], { env: { ...env, TYPED: [...preparation, line].join("\n"), SHELL: "/bin/bash", TERM: "xterm-256color" }, cwd: homedir(), stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout });
  const [stdout, stderr] = await Promise.all([child.stdout.text(), child.stderr.text()]);
  const code = await child.exited;
  return told(label, { line, out: stdout, err: stderr, code, ms: Date.now() - at, at });
};

const shot = (name: string) => {
  const file = path.join(out, `${name}.png`);
  const ran = windows ? Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(here, "shot.ps1"), file]) : Bun.spawnSync(["import", "-window", "root", file]);
  note(`shot ${name}: ${ran.exitCode} ${ran.stderr.toString().trim().slice(0, 300)}`);
};

const processes = () => {
  if (windows) return Bun.spawnSync(["tasklist", "/FO", "CSV", "/NH"]).stdout.toString().split("\n").filter((line) => /ownmcp|chrome\.exe/iu.test(line)).map((line) => line.split('","')[0]?.replace('"', "") ?? "");
  return Bun.spawnSync(["ps", "-eo", "comm="]).stdout.toString().split("\n").filter((line) => /ownmcp|^chrome/iu.test(line));
};
const tally = () => Object.fromEntries(Object.entries(Object.groupBy(processes(), (name) => name)).map(([name, held]) => [name, held?.length]));
const commandLineOf = (pid: number) => {
  if (windows) return Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`]).stdout.toString().trim();
  return readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " ").trim();
};

const { site, close } = await startSite({ ports: { origin: 0, transport: 8788 } });
let stays = way === "stays";
let round = { page: "", go: false, done: false, settled: 0, sent: 0 };
const html = (title: string, body: string) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`, { headers: { "content-type": "text/html", "cache-control": "no-store" } });
const signInPage = () =>
  html("Sign in", `<h1>Sign in to the fixture site</h1><form action="/login/finish"><input type="hidden" name="account" value="a"><input type="hidden" name="lasting" value="1"><button>Sign in</button></form><script>
const me = crypto.randomUUID();
(async () => {
  for (;;) {
    const answer = await (await fetch("/walk/go?page=" + me)).text();
    if (answer === "go") break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  ${stays ? `await fetch("/session", { method: "POST", body: JSON.stringify({ account: "a" }) }); document.title = "Signed in"; document.body.innerHTML = "<h1>Signed in</h1>"; await fetch("/walk/settled");` : `document.querySelector("button").click();`}
})();
</script>`);
Bun.serve({
  hostname: "127.0.0.1",
  port: 8787,
  idleTimeout: 0,
  fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/walk/go") {
      const page = url.searchParams.get("page") ?? "";
      if (round.page === "") round.page = page;
      if (!round.go || round.done || page !== round.page) return new Response("wait");
      round.done = true;
      round.sent = Date.now();
      return new Response("go");
    }
    if (url.pathname === "/walk/settled") {
      if (round.done && round.settled === 0) round.settled = Date.now();
      return new Response("ok");
    }
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("accept-encoding", "identity");
    const cookie = headers.get("cookie") ?? "";
    const signedIn = async () => (await fetch(`${site.origin}/session`, { headers: { cookie } })).ok;
    let reply: Response;
    if (request.method === "GET" && url.pathname === "/" && !(await signedIn())) reply = stays ? signInPage() : new Response(null, { status: 302, headers: { location: "/login" } });
    else if (request.method === "GET" && url.pathname === "/login") reply = signInPage();
    else {
      const body = request.method === "GET" ? undefined : await request.arrayBuffer();
      reply = await fetch(`${site.origin}${url.pathname}${url.search}`, { method: request.method, headers, redirect: "manual", ...(body === undefined ? {} : { body }) });
      if (url.pathname === "/home") reply = html("Home", `<h1>Home</h1><script>addEventListener("load", () => fetch("/walk/settled"));</script>`);
    }
    appendFileSync(path.join(out, "site.txt"), `[${since(Date.now())}] ${request.method} ${url.pathname}${url.search} ${reply.status}\n`);
    return reply;
  },
});

const stop = path.join(out, "watch.stop");
const windowsFile = path.join(out, "windows.txt");
writeFileSync(windowsFile, "");
Bun.spawn([process.execPath, path.join(here, "watch.ts"), source, windowsFile, stop], { stdout: "inherit", stderr: "inherit" });
type Shown = { readonly number: number; readonly owner: number; readonly name: string; readonly title?: string; readonly width?: number; readonly height?: number };
const samples = () =>
  readFileSync(windowsFile, "utf8").split("\n").filter((line) => line.includes("\t")).map((line) => {
    const [head = "{}", rest = "{}"] = line.split("\t");
    return { t: JSON.parse(head).t as number, ...(JSON.parse(rest) as { active: number; windows: ReadonlyArray<Shown>; error?: string }) };
  });
const keyOf = ({ number, owner }: Shown) => `${number}:${owner}`;
const isChrome = ({ name }: Shown) => /^chrome/iu.test(name);
const until = async <A>(read: () => A | undefined, ms: number) => {
  for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(50)) {
    const found = read();
    if (found !== undefined) return found;
  }
  return undefined;
};

const jsonIn = (text: string): any => {
  const start = text.search(/^[\[{]/mu);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
};

const guideFile = path.join(place, "guides", "local.txt");
const guide = readFileSync(guideFile, "utf8");
writeFileSync(path.join(out, "guide-installed.txt"), guide);
fact("guide is the file of the source", guide === readFileSync(path.join(source, "docs/guides/local.md"), "utf8"));
const lines = guide.split(/\r?\n/u).flatMap((line) => (/^ {4}\S/u.test(line) ? [line.trim()] : []));
const preparation = windows ? lines.filter((line) => line.startsWith("Set-Alias ")) : [];
const commands = lines.filter((line) => !/^(Set-Alias|alias) /u.test(line)).map((line) => line.replaceAll("linkedin", integration));
fact("commands", commands);
const [status = "", connect = "", list = "", follow = "", detect = "", client = ""] = commands;

fact("before: processes", tally());
fact("before: data folders", dataFolders.filter((folder) => existsSync(folder)));
fact("before: installed files", readdirSync(place, { recursive: true }).map(String).toSorted());
const claudeSettings = () => (existsSync(claudeFile) ? JSON.parse(readFileSync(claudeFile, "utf8")) : undefined);
fact("before: claude settings file", existsSync(claudeFile) ? { keys: Object.keys(claudeSettings()), mcpServers: claudeSettings().mcpServers ?? null } : "absent");
fact("before: other assistants", [".codex", ".grok"].filter((name) => existsSync(path.join(homedir(), name))));

await typed("empty-terminal", windows ? "$null" : "true");
await typed("claude-version", "claude --version");
await typed("claude-list-before", "claude mcp list");
if (windows) {
  await typed("the-line-alone", preparation.join("\n"));
  await typed("status-without-the-line", status);
}
else await typed("where-is-ownmcp", "command -v ownmcp");

await typed("status-app-closed", status, preparation);
fact("after status: processes", tally());
await Bun.sleep(3_000);
shot("status-opened-the-app");
fact("after status: windows", samples().at(-1)?.windows ?? []);
await typed("status-app-open", status, preparation);

if (way === "stays") {
  const chrome = windows ? Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", "(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe').'(default)'"]).stdout.toString().trim() : "google-chrome";
  Bun.spawn([chrome, "--no-first-run", "--no-default-browser-check", "about:blank"], { env: terminalEnv(), stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true }).unref();
  await Bun.sleep(10_000);
  shot("normal-chrome-open");
}
if (windows) {
  Bun.spawn(["cmd.exe", "/c", "start", "PowerShell of the person", "powershell.exe", "-NoProfile", "-NoExit", "-Command", "Write-Host 'the terminal of the person'"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  await Bun.sleep(4_000);
}

const signsIn = async (label: string, how: string) => {
  round = { page: "", go: false, done: false, settled: 0, sent: 0 };
  stays = how === "stays";
  const known = new Set(samples().flatMap(({ windows: held }) => held.map(keyOf)));
  const command = typed(`${label}-connect`, connect, preparation);
  const typedAt = Date.now();
  const opened = await until(() => {
    for (const { t, active, windows: held } of samples()) for (const one of held) if (isChrome(one) && !known.has(keyOf(one))) return { ...one, t, active };
    return undefined;
  }, 90_000);
  if (opened === undefined) {
    shot(`${label}-no-window`);
    fact(`${label}: window`, "none within 90 s");
    return { attempt: "", endedAt: Date.now(), answer: await command };
  }
  const gone = () => samples().find(({ t, windows: held, error }) => t > opened.t && error === undefined && !held.some((one) => keyOf(one) === keyOf(opened)))?.t;
  fact(`${label}: window opened after s`, (opened.t - typedAt) / 1000);
  fact(`${label}: window command line`, commandLineOf(opened.owner));
  await Bun.sleep(3_000);
  shot(`${label}-window`);
  const now = samples().at(-1);
  fact(`${label}: window on screen`, { shown: now?.windows, active: now?.active, chromeIsActive: now?.active === opened.number });
  const answer = await command;
  const attempt = /[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/u.exec(`${answer.out}${answer.err}`)?.[0] ?? "";
  fact(`${label}: attempt`, attempt);
  await Bun.sleep(7_000);
  let closedAt = 0;
  const closes = async (reason: string) => {
    closedAt = Date.now();
    note(`the person closes the window: ${reason}`);
    await closeWindowsOf(opened.owner);
  };
  if (how === "before") await closes("before a sign-in");
  else {
    round.go = true;
    await until(() => (round.settled === 0 ? undefined : true), 30_000);
    fact(`${label}: page settled at`, since(round.settled));
    if (how === "after") {
      await Bun.sleep(300);
      await closes("right after the sign-in");
    } else {
      await Bun.sleep(500);
      if (gone() === undefined) shot(`${label}-signed-in`);
      const left = await until(gone, 90_000);
      if (left === undefined) {
        fact(`${label}: window still open after s`, (Date.now() - round.settled) / 1000);
        shot(`${label}-still-open`);
        await typed(`${label}-list-window-open`, list, preparation);
        await closes("it stayed open");
      }
    }
  }
  const left = await until(gone, 30_000);
  fact(`${label}: window gone`, left === undefined ? "no" : { at: since(left), afterSettled: round.settled === 0 ? null : (left - round.settled) / 1000, afterClose: closedAt === 0 ? null : (left - closedAt) / 1000 });
  return { attempt, endedAt: left ?? Date.now(), answer };
};

const looks = async (label: string, attempt: string) => {
  const first = await typed(`${label}-list`, list, preparation);
  await typed(`${label}-follow`, follow.replace("ATTEMPT", attempt), preparation);
  const begunAt = Date.now();
  let again = first;
  for (let turn = 1; Date.now() - begunAt < 90_000; turn += 1) {
    await Bun.sleep(1_000);
    again = await typed(`${label}-list-again-${turn}`, list, preparation);
    if (jsonIn(again.out)?.attempts === undefined) break;
  }
  fact(`${label}: the list shows no running sign-in at`, since(again.at));
  await typed(`${label}-follow-at-the-end`, follow.replace("ATTEMPT", attempt), preparation);
  shot(`${label}-after`);
  return [jsonIn(first.out), jsonIn(again.out)];
};

const first = await signsIn("first", way);
let [, held] = await looks("first", first.attempt);
if (way === "before") {
  const second = await signsIn("second", "auto");
  [, held] = await looks("second", second.attempt);
}
const account: string | undefined = held?.accounts?.[0]?.selector;
fact("account", held?.accounts ?? null);

const detected = await typed("detect", detect, preparation);
fact("detect names", jsonIn(detected.out) ?? null);
const answer = await typed("client-connect", client, preparation);
const text = answer.out.replaceAll("\r", "").replace(/\u001b\[[0-9;?]*[A-Za-z]/gu, "");
const step = /Run this command:\n\n\s*(\S.*)/u.exec(text)?.[1]?.trim();
fact("client connect: command to run", step ?? null);
if (step !== undefined) await typed("the-command-of-the-answer", step);
await typed("claude-list-after", "claude mcp list");
await typed("claude-get-after", "claude mcp get ownmcp");
if (!windows) {
  const file = path.join(out, "claude-new-session.txt");
  const session = Bun.spawn(["script", "-qefc", "bash -ic claude", "/dev/null"], { env: { ...terminalEnv(), SHELL: "/bin/bash", TERM: "xterm-256color" }, cwd: homedir(), stdin: "ignore", stdout: Bun.file(file), stderr: "ignore" });
  await Bun.sleep(12_000);
  shot("claude-new-session");
  session.kill("SIGKILL");
  Bun.spawnSync(["pkill", "-KILL", "-x", "claude"]);
}

const entry = claudeSettings()?.mcpServers?.ownmcp;
fact("entry in the settings of Claude Code", entry ?? null);
if (entry !== undefined) {
  const at = Date.now();
  const child = Bun.spawn([entry.command, ...(entry.args ?? [])], { env: { ...terminalEnv(), ...(entry.env ?? {}) }, cwd: homedir(), stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  const replies = new Map<number, any>();
  const mcp = path.join(out, "mcp.txt");
  void (async () => {
    let rest = "";
    const decoder = new TextDecoder();
    for await (const part of child.stdout) {
      rest += decoder.decode(part, { stream: true });
      const parts = rest.split("\n");
      rest = parts.pop() ?? "";
      for (const line of parts.filter((one) => one.trim() !== "")) {
        appendFileSync(mcp, `[${since(Date.now())}] < ${line}\n`);
        const reply = JSON.parse(line);
        if (reply.id !== undefined && reply.method === undefined) replies.set(reply.id, reply);
      }
    }
  })();
  void child.stderr.text().then((error) => appendFileSync(mcp, `error output: ${error}\n`));
  const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "claude-code", version: "walk" }, "io.modelcontextprotocol/clientCapabilities": {} };
  const send = (message: { id: number; method: string; params: object }) => {
    const line = JSON.stringify({ jsonrpc: "2.0", ...message, params: { ...message.params, _meta: meta } });
    appendFileSync(mcp, `[${since(Date.now())}] > ${line}\n`);
    child.stdin.write(`${line}\n`);
    child.stdin.flush();
  };
  let id = 0;
  const ask = async (method: string, params: object) => {
    const mine = ++id;
    send({ id: mine, method, params });
    return until(() => replies.get(mine), 120_000);
  };
  const greeted = await ask("server/discover", {});
  fact("mcp: server/discover", { ms: Date.now() - at, answered: greeted?.result !== undefined, error: greeted?.error });
  const tools: ReadonlyArray<any> = (await ask("tools/list", {}))?.result?.tools ?? [];
  fact("mcp: tools", tools.map(({ name }) => name));
  const named = (word: string) => tools.find(({ name }) => name.endsWith(word));
  const call = async (word: string, input: object) => {
    const tool = named(word);
    if (tool === undefined) return fact(`mcp: ${word}`, "no such tool");
    note(`schema of ${tool.name}: ${JSON.stringify(tool.inputSchema)}`);
    const asked = Date.now();
    const properties = tool.inputSchema?.properties ?? {};
    const reply = await ask("tools/call", { name: tool.name, arguments: { ...("account" in properties && account !== undefined ? { account } : {}), ...input } });
    fact(`mcp: ${tool.name}`, { ms: Date.now() - asked, reply: reply?.result ?? reply?.error ?? "no reply within 120 s" });
  };
  await call("whoami", {});
  await call("get_conversation", { id: "c-1" });
  await call("send_message", { conversation: "c-1", text: "Hello from the walk" });
  child.stdin.end();
  await Promise.race([child.exited, Bun.sleep(10_000)]);
  child.kill();
}

const repair = path.join(path.dirname(guideFile), "..", "repair.txt");
fact("repair.txt one folder above", existsSync(repair) ? readFileSync(repair, "utf8") : "absent");
await typed("doctor", windows ? `& "${path.join(place, "ownmcp-engine.exe")}" doctor` : "/usr/bin/ownmcp-engine doctor");

Bun.spawn(windows ? ["cmd.exe", "/c", "start", "", path.join(process.env["APPDATA"] ?? "", "Microsoft\\Windows\\Start Menu\\Programs\\OwnMCP.lnk")] : ["bash", "-ic", "gtk-launch OwnMCP || ownmcp-desktop"], { env: terminalEnv(), stdin: "ignore", stdout: "ignore", stderr: "ignore" });
await Bun.sleep(12_000);
shot("app-window");
const presses = async (name: string, x: number, y: number) => {
  if (windows) {
    const ran = Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(here, "press.ps1"), "*", name, path.join(out, `app-${name.replaceAll(" ", "-")}.txt`)]);
    note(`press ${name}: ${ran.stdout.toString().trim()} ${ran.stderr.toString().trim().slice(0, 300)}`);
  } else Bun.spawnSync(["xdotool", "mousemove", String(x), String(y), "click", "1"]);
  await Bun.sleep(3_000);
  shot(`app-${name.replaceAll(" ", "-")}`);
};
await presses("Assistants", 162, 252);
await presses("claude-code", 800, 234);

if (way === "stays") {
  for (const name of ["grok-build", "codex-cli", "codex-desktop", "claude-desktop", "grok-terminal"]) await typed(`connect-${name}`, client.replace("claude-code", name), preparation);
  const ends = () => (windows ? Bun.spawnSync(["taskkill", "/F", "/T", "/IM", "ownmcp-desktop.exe"]) : Bun.spawnSync(["pkill", "-f", "ownmcp-desktop"]));
  ends();
  await Bun.sleep(3_000);
  fact("closed for the pipe: processes", tally());
  const at = Date.now();
  const piped = Bun.spawn([path.join(windows ? place : "/usr/bin", windows ? "ownmcp.exe" : "ownmcp"), "status", "show"], { env: terminalEnv(), stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const ended = piped.stdout.text().then(() => Date.now() - at);
  const code = await Promise.race([piped.exited, Bun.sleep(40_000).then(() => "still running")]);
  const exitMs = Date.now() - at;
  fact("status show into a pipe with the app closed", { code, exitMs, pipeEndedMs: await Promise.race([ended, Bun.sleep(20_000).then(() => "still open 20 s after the exit")]) });
}
if (windows && way === "after") {
  Bun.spawnSync(["taskkill", "/F", "/T", "/IM", "ownmcp-desktop.exe"]);
  await Bun.sleep(3_000);
  fact("closed for the pipe: processes", tally());
  const at = Date.now();
  const piped = Bun.spawn(["powershell.exe", "-NoProfile", "-Command", `${[...preparation, status].join("\n")}\nexit $LASTEXITCODE`], { env: terminalEnv(), stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const ended = piped.stdout.text().then(() => Date.now() - at);
  const code = await Promise.race([piped.exited, Bun.sleep(60_000).then(() => "still running")]);
  const exitMs = Date.now() - at;
  fact("PowerShell with status show into a pipe, the app closed", { code, exitMs, pipeEndedMs: await Promise.race([ended, Bun.sleep(30_000).then(() => "still open 30 s after the exit")]) });
}
if (way === "auto" || way === "before") {
  for (const seconds of [570, 630]) {
    const due = first.endedAt + seconds * 1000;
    note(`waits for ${seconds} s after the end of the sign-in`);
    await Bun.sleep(Math.max(0, due - Date.now()));
    await typed(`follow-after-${seconds}-s`, follow.replace("ATTEMPT", first.attempt), preparation);
  }
}
fact("at the end: processes", tally());
for (const folder of dataFolders) if (existsSync(folder)) note(`${folder}: ${readdirSync(folder).join(", ")}`);
writeFileSync(stop, "");
await close();
note("THE WALK REACHED ITS END");
process.exit(0);
