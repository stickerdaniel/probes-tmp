import { test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { connectReport, undoReport } from "../../../packages/actions/reports.ts";
import { qualifiedOperations } from "@ownmcp/actions/qualified";
import { Effect, Result } from "effect";
import { bytesOf, definition, destinationIn, installationOf, type Root, rootIn, using } from "./configurator-fixture.ts";
import { buildsOf, qualifiedBy } from "../src/clients/layer.ts";
import { system } from "../src/system.ts";
const bin = process.env["PROBE_BIN"] ?? path.join(process.env["PROBE_NPM"]!, "node_modules/.bin");
const win = process.platform === "win32";
const shell = process.env["PROBE_SHELL"] ?? "sh";
const { PATH: _p, Path: _q, ...inherited } = process.env;
const env = (where: Root) => ({ ...inherited, PATH: [bin, _p ?? _q].join(path.delimiter), HOME: path.join(where.root, "home"), USERPROFILE: path.join(where.root, "home"), CODEX_HOME: path.join(where.root, "home", ".codex") }) as any;
const starts = (where: Root) => { const r = Bun.spawnSync([win ? path.join(bin, "codex.cmd") : "codex", "mcp", "list"], { env: env(where), cwd: where.root }); return r.exitCode === 0 ? "ok" : `FAILS ${r.stderr.toString().split("\n").filter((l) => !l.startsWith("WARNING")).slice(0, 3).join("|")}`; };
const place = () => { const where = rootIn("r3h"); if (win) return where; const b = path.join(where.root, "home/.local/bin"); fs.mkdirSync(b, { recursive: true }); fs.symlinkSync(path.join(bin, "codex"), path.join(b, "codex")); return where; };
type Own = { command: string; args: string };
const bare: { [k: string]: string } = {
  tables: `# top\nmodel = "m" # keep\n\n[mcp_servers.other]\ncommand = "x" # why\n[mcp_servers.other.env]\nK = "v"\n\n[tui]\nnotifications = true\n# end\n`,
  "no servers": `model = "m"\n`, "no newline at end": `[mcp_servers.other]\ncommand = "x"`,
  inline: `# top\nmcp_servers = { other = { command = "x", env = { K = "v" } }, web = { url = "https://a.b" } } # mine\n\n[tui]\nnotifications = true\n`,
  "inline empty": `mcp_servers = {}\n`,
  dotted: `mcp_servers.other.command = "x" # why\n# note\nmcp_servers.other.env.K = "v"\n\n[tui]\nnotifications = true\n`,
  "dotted value": `mcp_servers.other = { command = "x", note = "mine" }\n`,
  "dotted and header": `mcp_servers.other.command = "x"\n\n[mcp_servers.third]\ncommand = "y"\n# c\n`,
  "header with inline": `[mcp_servers]\nother = { command = "x", env = { K = "v" } } # c\n`,
  "header with dotted": `[mcp_servers]\nother.command = "x"\nother.env.K = "v" # c\n\n[tui]\nnotifications = true\n`,
  "header with comment": `[mcp_servers] # mine\n[mcp_servers.other] # c\ncommand = "x"\n`,
  "quoted header": `["mcp_servers".other]\ncommand = "x"\n`, "single quoted key": `'mcp_servers' = { other = { command = "x" } }\n`,
  "spaced header": `[ mcp_servers . other ]\ncommand = "x"\n`, "crlf inline": `model = "m"\r\nmcp_servers = { other = { command = "x" } }\r\n`,
  "bom inline": `﻿mcp_servers = { other = { command = "x" } }\n`, "bom dotted": `﻿mcp_servers.other.command = "x"\n`, "bom tables": `﻿[mcp_servers.other]\ncommand = "x"\n`,
  "profile servers": `[profiles.work.mcp_servers.other]\ncommand = "x"\n`, "inline arrays": `mcp_servers = { other = { command = "x", args = [ # c\n  "b",\n] } }\n`,
  "indented header": `  [mcp_servers.other]\n  command = "x"\n`,
};
const wrap = (own: (o: Own) => string) => own;
const owned: { [k: string]: (o: Own) => string } = {
  table: wrap(({ command, args }) => `[mcp_servers.other]\ncommand = "x"\n\n[mcp_servers.ownmcp]\n${command}\n${args}\n\n[tui]\nnotifications = true\n`),
  "table env": wrap(({ command, args }) => `[mcp_servers.ownmcp]\n${command}\n${args}\nenv = { MY = "1" } # mine\n\n[mcp_servers.other]\ncommand = "x"\n`),
  "table env table": wrap(({ command, args }) => `[mcp_servers.ownmcp]\n${command}\n${args}\n\n[mcp_servers.ownmcp.env]\nMY = "1"\n\n[mcp_servers.other]\ncommand = "x"\n`),
  "table limits": wrap(({ command, args }) => `[mcp_servers.ownmcp]\n${command}\n${args}\nenabled_tools = ["a"]\nstartup_timeout_sec = 9\n\n[mcp_servers.other]\ncommand = "x"\n`),
  "comment above": wrap(({ command, args }) => `# about ownmcp\n[mcp_servers.ownmcp]\n${command}\n${args}\n\n[mcp_servers.other]\ncommand = "x"\n`),
  "comment in": wrap(({ command, args }) => `[mcp_servers.ownmcp]\n${command}\n# mine\n${args} # c\n\n[mcp_servers.other]\ncommand = "x"\n`),
  "header comment": wrap(({ command, args }) => `[mcp_servers.ownmcp] # mine\n${command}\n${args}\n\n[mcp_servers.other]\ncommand = "x"\n`),
  "quoted name": wrap(({ command, args }) => `[mcp_servers."ownmcp"]\n${command}\n${args}\nenv = { MY = "1" }\n\n[mcp_servers.other]\ncommand = "x"\n`),
  inline: wrap(({ command, args }) => `mcp_servers = { other = { command = "x", env = { K = "v" } }, ownmcp = { ${command}, ${args} } } # c\nmodel = "m"\n`),
  "inline first": wrap(({ command, args }) => `mcp_servers = { ownmcp = { ${command}, ${args}, env = { MY = "1" } }, other = { command = "x" } }\nmodel = "m"\n`),
  "inline alone": wrap(({ command, args }) => `mcp_servers = { ownmcp = { ${command}, ${args} } }\nmodel = "m"\n`),
  "header inline": wrap(({ command, args }) => `[mcp_servers]\n# about other\nother = { command = "x" }\nownmcp = { ${command}, ${args}, env = { MY = "1" } } # c\n`),
  "header dotted": wrap(({ command, args }) => `[mcp_servers]\nother.command = "x"\nownmcp.${command}\nownmcp.${args}\nownmcp.env.MY = "1"\n`),
  dotted: wrap(({ command, args }) => `mcp_servers.other.command = "x"\nmcp_servers.ownmcp.${command}\nmcp_servers.ownmcp.${args}\nmcp_servers.ownmcp.env.MY = "1" # c\n# note\nmodel = "m"\n`),
  "dotted value": wrap(({ command, args }) => `mcp_servers.other = { command = "x" }\nmcp_servers.ownmcp = { ${command}, ${args} }\nmodel = "m"\n`),
  "dotted other, own table": wrap(({ command, args }) => `mcp_servers.other.command = "x"\n\n[mcp_servers.ownmcp]\n${command}\n${args}\nenv = { MY = "1" }\n`),
};
const parsed = (text: string) => Bun.TOML.parse(text.replace(/^﻿/u, "")) as any;
const split = (text: string) => { const { mcp_servers: { ownmcp, ...other } = {} as any, ...rest } = parsed(text); return { ownmcp, person: JSON.stringify({ other, rest }) }; };
const comments = (text: string) => (text.match(/#[^\n\r]*/gu) ?? []).join("|");
const blockOf = (report: string) => report.split("\n").filter((l) => l.startsWith("  ")).map((l) => l.slice(2)).join("\n");
const follow = (where: Root, file: string, report: string): string => {
  const text = fs.readFileSync(file, "utf8"); const block = blockOf(report);
  if (report.includes("Run this command:")) { const o = { env: env(where), cwd: where.root }; const r = shell === "typed" ? Bun.spawnSync(["cmd.exe", "/d"], { ...o, stdin: Buffer.from(`${block}\r\n`) }) : shell === "verbatim" ? Bun.spawnSync(["cmd.exe", "/d", "/s", "/c", `"${block}"`], { ...o, windowsVerbatimArguments: true }) : Bun.spawnSync(shell === "cmd" ? ["cmd.exe", "/d", "/c", block] : (shell === "sh" || shell === "zsh") ? [shell, "-c", block] : [shell, "-NoProfile", ...(shell === "powershell" ? ["-ExecutionPolicy", "Bypass"] : []), "-Command", block], { env: env(where), cwd: where.root }); if (r.exitCode !== 0) console.log("SHELL", shell, block, r.stdout.toString(), r.stderr.toString()); return `${shell}(${r.exitCode})`; }
  if (report.includes("Add this entry to")) { fs.writeFileSync(file, `${text}\n${block}\n`); return "append"; }
  if (report.includes("Set the value of mcp_servers.ownmcp.args")) { const at = /ownmcp[\s\S]*?args\s*=\s*/u.exec(text)!; const start = at.index + at[0].length; const end = text.indexOf("]", start) + 1; fs.writeFileSync(file, text.slice(0, start) + block + text.slice(end)); return "args"; }
  if (report.includes("Replace mcp_servers.ownmcp in")) { fs.writeFileSync(file, text.replace(/\[mcp_servers\.ownmcp\][^[]*(?:\[[^\]\n]*\]\n(?!\[)[^[]*?)??(?=\n\[|$)/u, block)); return "replace"; }
  if (/Remove mcp_servers\.ownmcp from/u.test(report)) { const lines = text.split("\n"); let own = false; const out = lines.filter((l) => { if (/^\s*\[/u.test(l)) own = /^\s*\[mcp_servers\.ownmcp[\].]/u.test(l); return !own; }); fs.writeFileSync(file, out.join("\n")); return "remove"; }
  return "none";
};
const modes: any = win ? { "no write": () => Effect.succeed(false) } : { "no write": () => Effect.succeed(false), real: undefined };
for (const [mode, off] of Object.entries(modes) as any) {
  const opts = (where: Root) => ({ qualifies: off ?? qualifiedBy(qualifiedOperations, system, buildsOf(system, where.surroundings)) });
  const ask = async (where: Root, op: "connect" | "undo", client: "codex-cli" | "codex-desktop", profile: string) => {
    const r: any = await using(where, (c): any => (op === "connect" ? c.connect({ client: definition(client), profile }) : c.undo({ client: definition(client) })), opts(where));
    if (Result.isFailure(r)) return { state: `ERROR ${(r.failure as any)._tag}`, report: "" };
    const s: any = r.success; return { state: `${s.state}${s.reason ? `/${s.reason}` : ""}${s.changed ? `/changed ${s.changed}` : ""}`, report: op === "connect" ? connectReport(s, { client } as any) : undoReport(s, { client } as any) };
  };
  const run = async (kind: string, name: string, where: Root, before: string, op: "connect" | "undo", client: "codex-cli" | "codex-desktop", profile: string) => {
    const file = destinationIn(where, definition(client)); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, before);
    const first = starts(where); const { state, report } = await ask(where, op, client, profile); const same = bytesOf(file) === before;
    const how = state.startsWith("client_managed") ? follow(where, file, report) : "-";
    const after = bytesOf(file) ?? ""; const started = starts(where);
    let check = ""; try { const [b, a] = [split(before), split(after)]; const lost: string[] = []; if (b.person !== a.person) lost.push(`PERSON ${b.person} -> ${a.person}`); if (comments(before) !== comments(after)) lost.push(`comments ${comments(before)} -> ${comments(after)}`); const want = JSON.stringify(["--client-profile", profile, "--installation", installationOf(where)]); if (op === "undo" ? a.ownmcp !== undefined : JSON.stringify(a.ownmcp?.args) !== want) lost.push(`ENTRY ${JSON.stringify(a.ownmcp)}`); if (op === "connect" && b.ownmcp) { const { args: _, ...x } = b.ownmcp; const { args: __, ...y } = a.ownmcp ?? {}; if (JSON.stringify(x) !== JSON.stringify(y)) lost.push(`OWN VALUES ${JSON.stringify(x)} -> ${JSON.stringify(y)}`); } check = lost.join("; ") || "all kept"; } catch (e) { check = `BROKEN ${String(e)}`; }
    const again = started === "ok" ? (await ask(where, op, client, profile)).state : "-";
    const bad = /FAILS|PERSON|ENTRY|OWN VALUES|BROKEN/u.test(started + check);
    console.log(`${bad ? "BAD" : "RESULT"} [${mode}] ${kind} | ${name} | ${client} | started ${first} | ${state} | untouched ${same} | ${how} | then ${started} | ${check} | again ${again}`);
    if (bad) console.log(`  report: ${JSON.stringify(report)}\n  before: ${JSON.stringify(before)}\n  after: ${JSON.stringify(after)}`);
  };
  for (const client of ["codex-cli", "codex-desktop"] as const) {
    if (client === "codex-desktop" && mode === "no write") continue;
    for (const [name, text] of Object.entries(bare)) test(`${mode} connect ${client} ${name}`, () => run("connect", name, place(), text, "connect", client, "default"), 60_000);
    for (const [name, text] of Object.entries(owned)) {
      const own = (where: Root, profile: string, installation = installationOf(where)) => text({ command: `command = ${JSON.stringify(where.command)}`, args: `args = ["--client-profile", "${profile}", "--installation", "${installation}"]` });
      test(`${mode} change ${client} ${name}`, async () => { const w = place(); await run("change", name, w, own(w, "work"), "connect", client, "default"); }, 60_000);
      test(`${mode} moved ${client} ${name}`, async () => { const w = place(); await run("other installation", name, w, own(w, "default", "abcdefghijklmnopqrstuvwxyz"), "connect", client, "default"); }, 60_000);
      test(`${mode} undo ${client} ${name}`, async () => { const w = place(); await run("undo", name, w, own(w, "default"), "undo", client, "default"); }, 60_000);
    }
  }
}
