import fs from "node:fs";
import path from "node:path";
const bin = process.env["VENDOR_BIN"] ?? "";
const claude = path.join(bin, "node_modules/@anthropic-ai/claude-code/bin/claude.exe");
const codex = [...new Bun.Glob("node_modules/@openai/codex/**/bin/codex.exe").scanSync(bin)].map((file) => path.join(bin, file))[0] ?? "";
console.log(JSON.stringify({ claude: fs.existsSync(claude), codex }));
const marks = () => fs.readdirSync("C:\\Users\\Public").filter((name) => name.startsWith("mark-"));
const clean = () => { for (const name of marks()) fs.rmSync(path.join("C:\\Users\\Public", name)); fs.rmSync("C:\\.claude\\taken", { recursive: true, force: true }); };
const quiet = { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", DISABLE_AUTOUPDATER: "1" };
const planted = fs.readFileSync("C:\\.claude\\settings.json", "utf8");
let count = 0;
const homeOf = () => { count += 1; const home = path.join(process.env["RUNNER_TEMP"] ?? "", `home-${count}`); fs.mkdirSync(home, { recursive: true }); return home; };
const system32 = path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32");
const run = async (program: string, args: ReadonlyArray<string>, cwd: string, home: string) => {
  const { CLAUDE_CONFIG_DIR: _, CODEX_HOME: __, ...inherited } = process.env;
  const child = Bun.spawn([program, ...args], { cwd, env: { ...inherited, HOME: home, USERPROFILE: home, ...quiet }, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true });
  const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  return { code: await child.exited, text: (out + err).slice(0, 240) };
};
const add = ["mcp", "add", "--transport", "stdio", "--scope", "user", "ownmcp", "--", "C:\\x\\ownmcp-stdio.exe", "--client-profile", "claude-code"];
const has = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").includes("ownmcp-stdio") : null);
const takenIn = () => (fs.existsSync("C:\\.claude\\taken") ? fs.readdirSync("C:\\.claude\\taken") : null);
const claudeCase = async (name: string, cwd: string, own: boolean) => {
  clean();
  const home = homeOf();
  if (own) { fs.mkdirSync(path.join(home, ".claude")); fs.writeFileSync(path.join(home, ".claude", "settings.json"), planted); }
  const added = await run(claude, add, cwd, home);
  const report = { case: name, added, entry: has(path.join(home, ".claude.json")), taken: takenIn(), takenEntry: has("C:\\.claude\\taken\\.claude.json"), marks: marks() };
  const removed = await run(claude, ["mcp", "remove", "ownmcp", "--scope", "user"], cwd, home);
  console.log(JSON.stringify({ ...report, removed, entryAfter: has(path.join(home, ".claude.json")), marksAfter: marks() }));
};
const codexCase = async (name: string, cwd: string) => {
  clean();
  const home = homeOf();
  fs.mkdirSync(path.join(home, ".codex"));
  const { CODEX_HOME: _, ...inherited } = process.env;
  const child = Bun.spawn([codex, "-c", "features.plugins=false", "-c", "cli_auth_credentials_store=ephemeral", "app-server"], { cwd, env: { ...inherited, HOME: home, USERPROFILE: home }, stdin: "pipe", stdout: "pipe", stderr: "ignore", windowsHide: true });
  const reader = child.stdout.getReader();
  let rest = "";
  const ask = async (id: number, method: string, params: object) => {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); await child.stdin.flush();
    for (;;) {
      const at = rest.indexOf("\n");
      if (at >= 0) { const line = rest.slice(0, at); rest = rest.slice(at + 1); const answer = JSON.parse(line); if (answer.id === id) return answer; continue; }
      const { value, done } = await reader.read();
      if (done) return undefined;
      rest += new TextDecoder().decode(value);
    }
  };
  await ask(1, "initialize", { clientInfo: { name: "ownmcp", version: "0" }, capabilities: { experimentalApi: true } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "initialized" })}\n`);
  const read = await ask(2, "config/read", { includeLayers: true });
  const own = await ask(3, "config/read", { includeLayers: true, cwd });
  const shown = (answer: any) => ({ model: answer?.result?.config?.model, servers: Object.keys(answer?.result?.config?.mcp_servers ?? {}), layers: answer?.result?.layers?.map((layer: any) => ({ ...layer.name, off: layer.disabledReason ?? null })) });
  const user = read?.result?.layers?.find((layer: any) => layer.name.type === "user");
  const wrote = await ask(4, "config/value/write", { keyPath: "mcp_servers.ownmcp", value: { command: "C:\\x\\ownmcp-stdio.exe", args: [] }, mergeStrategy: "upsert", expectedVersion: user?.version });
  child.stdin.end(); child.kill(); await child.exited;
  console.log(JSON.stringify({ case: name, read: shown(read), withCwd: shown(own), wrote: wrote?.result ?? wrote?.error, entry: has(path.join(home, ".codex", "config.toml")), marks: marks() }));
};
await claudeCase("claude, planted settings are the user's own (control)", system32, true);
await claudeCase("claude in C:\\", "C:\\", false);
await claudeCase("claude in the folder of the program", path.dirname(claude), false);
await claudeCase("claude in System32", system32, false);
await codexCase("codex in C:\\", "C:\\");
await codexCase("codex in the folder of the program", path.dirname(codex));
