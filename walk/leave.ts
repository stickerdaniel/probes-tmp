import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const [source = "", out = ""] = process.argv.slice(2);
const { platform } = process;
mkdirSync(out, { recursive: true });
const log = path.join(out, "walk.txt");
const note = (text: string) => {
  console.log(text);
  appendFileSync(log, `${text}\n`);
};
let bad = 0;
const check = (name: string, good: boolean, detail: unknown = "") => {
  if (!good) bad += 1;
  note(`${good ? "GOOD" : "BAD "} ${name}${good ? "" : ` ${JSON.stringify(detail)}`}`);
};

const guide = readFileSync(path.join(source, "docs/guides/leave-client.md"), "utf8");
const lines = guide.split(/\r?\n/u).flatMap((line) => (/^ {4}\S/u.test(line) ? [line.trim()] : []));
const start = { win32: "Set-Alias ", darwin: "alias " }[platform as string];
const preparation = lines.filter((line) => start !== undefined && line.startsWith(start));
const [undo = ""] = lines.filter((line) => !/^(Set-Alias|alias) /u.test(line));
note(`preparation ${JSON.stringify(preparation)}, command ${JSON.stringify(undo)}`);
const connect = "ownmcp client connect --client claude-code";
check("the setup guide has the line that connects", readFileSync(path.join(source, "docs/guides/local.md"), "utf8").includes(connect));

const local = path.join(homedir(), ".local", "bin");
const env = { ...process.env, PATH: [local, process.env["PATH"] ?? ""].join(path.delimiter), TERM: "dumb" } as Record<string, string>;
delete env["CI"];
type Ran = { readonly code: number | null; readonly said: string };
let turn = 0;
const typed = async (line: string): Promise<Ran> => {
  turn += 1;
  const text = `${[...preparation, line].join("\n")}\n`;
  const command = platform === "win32" ? ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", `${text}exit $LASTEXITCODE`] : platform === "darwin" ? ["/bin/zsh", "-f"] : ["/bin/sh"];
  const [first, second] = [path.join(out, `${turn}.stdout.txt`), path.join(out, `${turn}.stderr.txt`)];
  const child = Bun.spawn(command, { env, cwd: homedir(), stdin: platform === "win32" ? "ignore" : Buffer.from(text), stdout: Bun.file(first), stderr: Bun.file(second), timeout: 120_000 });
  const code = await child.exited;
  const said = `${readFileSync(first, "utf8")}${readFileSync(second, "utf8")}`.replaceAll("\r", "").trim();
  note(`\n$ ${line}\n[exit ${code}]\n${said}\n`);
  return { code, said };
};
const stepIn = ({ said }: Ran) => /Run this command:\n\n\s*(\S.*)/u.exec(said)?.[1]?.trim();

type Entry = { readonly command: string; readonly args?: ReadonlyArray<string> };
const claudeEntry = (): Entry | undefined => {
  const file = path.join(homedir(), ".claude.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).mcpServers?.ownmcp : undefined;
};
const codexFile = path.join(homedir(), ".codex", "config.toml");
const codexEntry = (): Entry | undefined => (existsSync(codexFile) ? (Bun.TOML.parse(readFileSync(codexFile, "utf8")) as any).mcp_servers?.ownmcp : undefined);

const session = (entry: Entry, name: string) => {
  const child = Bun.spawn([entry.command, ...(entry.args ?? [])], { env, cwd: homedir(), stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  let text = "";
  void (async () => {
    const decoder = new TextDecoder();
    for await (const part of child.stdout) text += decoder.decode(part, { stream: true });
  })();
  let error = "";
  void child.stderr.text().then((said) => (error = said));
  const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name, version: "walk" }, "io.modelcontextprotocol/clientCapabilities": {} };
  let id = 0;
  const ask = async (method: string, params: object, wait = 60_000) => {
    const mine = ++id;
    try {
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: mine, method, params: { ...params, _meta: meta } })}\n`);
      child.stdin.flush();
    } catch (failure) {
      return { ended: String(failure) };
    }
    for (const end = Date.now() + wait; Date.now() < end; await Bun.sleep(50)) {
      const line = text.split("\n").find((one) => one.includes(`"id":${mine}`));
      if (line !== undefined) return JSON.parse(line);
      if (child.exitCode !== null) return { ended: child.exitCode, text: text.slice(-600), error: error.slice(-600) };
    }
    return { silent: wait, text: text.slice(-600) };
  };
  const status = () => ask("tools/call", { name: "ownmcp_status_show", arguments: {} });
  return { child, status, close: () => child.kill() };
};
const works = (answer: any) => answer?.result !== undefined && answer.result.isError !== true;
const tried = async (entry: Entry | undefined, name: string) => {
  if (entry === undefined) return { none: "no entry" };
  const held = session(entry, name);
  const answer = await held.status();
  held.close();
  return answer;
};

const status = await typed("ownmcp status show");
check("status show answers", status.code === 0);
const connects = async () => {
  const answer = await typed(connect);
  check("connect answers", answer.code === 0);
  const step = stepIn(answer);
  if (step !== undefined) check("the command of the answer runs", (await typed(step)).code === 0);
  check("Claude Code has the entry", claudeEntry() !== undefined);
};
await connects();
const entry = claudeEntry();
const open = session(entry ?? { command: "none" }, "claude-code");
check("a session of the assistant works", works(await open.status()));

const undone = await typed(undo);
const endedAt = Date.now();
check("undo answers", undone.code === 0);
check("the answer says that the assistant is disconnected", undone.said.includes("Claude Code is disconnected from OwnMCP."), undone.said);
await Promise.race([open.child.exited, Bun.sleep(20_000)]);
check("the open session ended", open.child.exitCode !== null, "still open after 20 s");
note(`the open session ended ${Date.now() - endedAt} ms after the answer`);
open.close();
const refused = await tried(entry, "claude-code");
check("a new session with the old entry gets no access", !works(refused) && JSON.stringify(refused).includes("AssistantDisconnected"), refused);
note(`refusal ${JSON.stringify(refused).slice(0, 700)}`);
const left = claudeEntry() !== undefined;
const step = stepIn(undone);
check("the answer names a step exactly when the entry is still there", left === (step !== undefined), { left, step });
if (step !== undefined) check("the step removes the entry", (await typed(step)).code === 0 && claudeEntry() === undefined);
check("Claude Code no longer lists OwnMCP", !(await typed("claude mcp list")).said.includes("ownmcp"));
check("a second undo answers the same", (await typed(undo)).said.includes("Claude Code is disconnected from OwnMCP."));

await connects();
check("the assistant has its access again after a new connect", works(await tried(claudeEntry(), "claude-code")));

mkdirSync(path.dirname(codexFile), { recursive: true });
const shared = await typed("ownmcp client connect --client codex-cli --profile claude-code");
check("a second assistant connects to the same profile", shared.code === 0);
const codexStep = stepIn(shared);
check("the answer names the step for Codex", codexStep?.startsWith("codex mcp add ownmcp ") === true, shared.said);
if (codexStep !== undefined) check("the step for Codex runs", (await typed(codexStep)).code === 0);
check("Codex has the entry", codexEntry() !== undefined, shared.said);
check("the second assistant works", works(await tried(codexEntry(), "codex")));
const asked = await typed(undo);
check("undo changes nothing at first and names the other assistant", asked.said.includes("Codex") && asked.said.includes("Nothing was changed"), asked.said);
check("the first assistant still works", works(await tried(claudeEntry(), "claude-code")));
const both = await typed(`${undo} --others true`);
check("undo with --others true disconnects both", both.code === 0 && both.said.includes("Claude Code is disconnected from OwnMCP.") && both.said.includes("Codex"), both.said);
const [firstEntry, secondEntry] = [claudeEntry(), codexEntry()];
check("both entries are still there for the last check", firstEntry !== undefined && secondEntry !== undefined, { firstEntry, secondEntry });
for (const [name, held] of [["claude-code", claudeEntry() ?? entry], ["codex", codexEntry()]] as const) {
  const answer = await tried(held, name);
  check(`${name} has no access any more`, JSON.stringify(answer).includes("AssistantDisconnected"), answer);
}

for (const other of ["grok-build", "codex-cli", "codex-desktop"]) {
  const answer = await typed(undo.replace("claude-code", other));
  check(`undo for ${other} answers`, answer.code === 0 && answer.said.includes("is disconnected from OwnMCP."), answer.said);
}
check("the accounts still answer", (await typed("ownmcp account list")).code === 0);
note(`END ${bad} bad`);
process.exit(bad === 0 ? 0 : 1);
