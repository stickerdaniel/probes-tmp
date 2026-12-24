import fs from "node:fs";
import path from "node:path";
import { bytesOf, definition, installationOf, outcomeOf, using, type Root } from "./configurator-fixture.ts";

import { fileOf, npm, put, real } from "./r2-lib.ts";

const seed0 = Number(process.env["SEED"] ?? 1);
const minutes = Number(process.env["MINUTES"] ?? 20);
const lanes = Number(process.env["LANES"] ?? 4);
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const codexBin = path.join(npm, "node_modules/.bin/codex");
const listed = async (home: string) => { const r = Bun.spawn([codexBin, "mcp", "list", "--json"], { env: { PATH: process.env["PATH"], HOME: home }, stdout: "pipe", stderr: "pipe" }); const [out, err] = [await new Response(r.stdout).text(), await new Response(r.stderr).text()]; return { exit: await r.exited, out, err: err.split("\n").filter((l) => !l.startsWith("WARNING")).join("\n").slice(0, 400) }; };

const make = (r: () => number, command: string, installation: string) => {
  const pick = <A>(xs: readonly A[]): A => xs[Math.floor(r() * xs.length)]!;
  const chance = (p: number) => r() < p;
  let n = 0;
  const note = () => `# note ${++n}${pick(["", " [x]", " = 1", ' "q"', " token"])}`;
  const gap = () => pick(["", "", "\n", `${note()}\n`, `\n${note()}\n`, `${note()}\n\n`, `  ${note()}\n`, `${note()}\n${note()}\n`, "\n\n\n"]);
  const tail = () => pick(["", "", "", ` ${note()}`, "  "]);
  const top = [
    () => `model = "m"${tail()}\n`, () => `approval_policy = "on-request"${tail()}\n`, () => `notify = ["a", "b"]${tail()}\n`,
    () => `notify = [\n  "a", ${note()}\n  ${note()}\n  "b",\n]\n`, () => `developer_instructions = """\n# not a comment\nline\n"""${tail()}\n`,
    () => `tools = { web_search = true }${tail()}\n`, () => `sandbox_workspace_write.network_access = true${tail()}\n`, () => `tui.notifications = true\n`,
    () => `"model_provider" = 'openai'\n`, () => `shell_environment_policy = { set = { A = "1" } }${tail()}\n`, () => `features.web_search_request = true\n`,
  ];
  const tables = [
    () => `[projects."/home/a b"]${tail()}\ntrust_level = "trusted"${tail()}\n`, () => `[projects.'C:\\Users\\a b']\ntrust_level = "trusted"\n`,
    () => `[profiles.fast]\nmodel = "x"${tail()}\n`, () => `[features]\n${gap()}web_search_request = true\n`, () => `[notice]\nhide_full_access_warning = true\n`,
    () => `[tui]\nnotifications = true\n`, () => `[[skills.config]]\npath = "/a"\nenabled = true\n\n[[skills.config]]\npath = "/b"\nenabled = false\n`,
    () => `[history]\npersistence = "none"${tail()}\n`, () => `[model_providers.p]\nname = "p"\nbase_url = "http://x"\nenv_key = "K"\nhttp_headers = { A = "b" }${tail()}\n`,
  ];
  const server = (name: string, i: number) => pick([
    () => `[mcp_servers.${name}]${tail()}\n${gap()}command = "x"${tail()}\n`,
    () => `[mcp_servers.${name}]\ncommand = "x"\nargs = [\n  "a", ${note()}\n  "b",\n]\n`,
    () => `[mcp_servers.${name}]\ncommand = "x"\n${gap()}env = { K = "v" }${tail()}\n`,
    () => `[mcp_servers.${name}]\ncommand = "x"\n${gap()}[mcp_servers.${name}.env]${tail()}\nK = "v"${tail()}\n`,
    () => `[mcp_servers.${name}]\nurl = "https://e.x/${i}"\nbearer_token_env_var = "T"\n${gap()}[mcp_servers.${name}.http_headers]\nA = "b"\n`,
    () => `[mcp_servers."${name}"]\ncommand = 'x'\nenabled = false${tail()}\n`,
    () => `[ mcp_servers . ${name} ]\ncommand="x"\n`,
    () => `[mcp_servers.${name}.env]\nK = "v"\n${gap()}[mcp_servers.${name}]\ncommand = "x"\n`,
    () => `["mcp_servers".${name}]\ncommand = "x"\n`,
    () => `  [mcp_servers.${name}]\n    command = "x"\n    env.K = "v"${tail()}\n`,
    () => `[mcp_servers.${name}]\ncommand = "x"\n${gap()}[mcp_servers.${name}.tools.do]\napproval_mode = "approve"\n`,
  ])();
  const names = ["other", "third", "ownmcp2", "my-ownmcp"].slice(0, Math.floor(r() * 4));
  const own = () => {
    const c = `command = ${JSON.stringify(command)}`; const a = `args = ${JSON.stringify(["--client-profile", "default", "--installation", installation])}`;
    return pick([
      () => `[mcp_servers.ownmcp]\n${c}\n${a}\n`, () => `[mcp_servers.ownmcp]\n${a}\n${c}\n`, () => `[mcp_servers.ownmcp ]\n${c}\n\n${a}\n`,
      () => `[mcp_servers.ownmcp]\n  ${c}\n  ${a.replace(/","/gu, '",\n   "')}\n`, () => `[mcp_servers.ownmcp]\n${c}\n${a}\nstartup_timeout_sec = 20\n`,
      () => `[mcp_servers.ownmcp]\nenabled = true\n${c}\n${a}\nenabled_tools = [\n  "a",\n  "b"\n]\n`, () => `[mcp_servers.ownmcp]\n${c}   \n${a}\t\n`,
      () => `[mcp_servers.ownmcp]\n${c.replaceAll('"', "'")}\n${a.replaceAll('"', "'")}\n`, () => `[mcp_servers.ownmcp]\n${c}\n${a.replaceAll('"--client-profile"', '"""--client-profile"""')}\n`,
      () => `[mcp_servers.ownmcp]\n${c}\n${a}\n[mcp_servers.ownmcp.tools.do]\napproval_mode = "approve"\n`,
      () => `[mcp_servers.ownmcp]\n${c}\n${a}\nenv_vars = ["A"]\n`, () => `[mcp_servers.ownmcp]\n${c}\n${a}\nenv = {}\n`,
      () => `[mcp_servers.ownmcp]${tail()}\n${gap()}${c}${tail()}\n${gap()}${a}${tail()}\n`,
      () => `[mcp_servers.ownmcp]\n${c}\n${a}\nenv.A = "1"\n`, () => `[mcp_servers.ownmcp]\n${c}\n${a}\ncwd = "/tmp"\n`,
    ])();
  };
  const grouped = chance(0.2);
  const hasOwn = chance(0.4);
  const blocks: string[] = [];
  const free = grouped
    ? [`[mcp_servers]${tail()}\n${gap()}${names.map((name) => pick([`${name} = { command = "x" }${tail()}\n`, `${name}.command = "x"\n`, `${name} = { command = "x", env = { K = "v" } }\n${gap()}`])).join("")}`]
    : [...(chance(0.15) ? [`[mcp_servers]${tail()}\n`] : []), ...names.map(server)];
  blocks.push(...free, ...(hasOwn ? [own()] : []), ...tables.filter(() => chance(0.25)).map((t) => t()));
  const order = chance(0.5) ? blocks.map((b) => [r(), b] as const).sort((a, b) => a[0] - b[0]).map(([, b]) => b) : blocks;
  const inlineTop = chance(0.1) && !grouped && !hasOwn ? pick([() => `mcp_servers = { other = { command = "x" } }${tail()}\n`, () => `mcp_servers.other.command = "x"\n`, () => `mcp_servers = {}\n`, () => `mcp_servers.other = { command = "x" }${tail()}\n`]) : undefined;
  const tops = top.filter(() => chance(0.2)).map((t) => t());
  let text = [...tops.flatMap((t) => [gap(), t]), ...(inlineTop === undefined ? [] : [gap(), inlineTop()]), ...order.filter((b) => inlineTop === undefined || !/mcp_servers/u.test(b)).flatMap((b) => [gap(), b])].join("") + gap();
  if (chance(0.15)) text = text.replace(/\n$/u, "");
  if (chance(0.1)) text = text.replace(/\n/gu, "\r\n");
  if (chance(0.05)) text = `\ufeff${text}`;
  return text;
};

const ownLine = (line: string) => /^\s*(?:\[\s*mcp_servers\.ownmcp\s*\]|command\s*=.*ownmcp-stdio.*|args\s*=.*--client-profile.*)\s*$/u.test(line);
const linesOf = (text: string) => text.replace(/^\ufeff/u, "").split(/\r?\n/u).map((l) => l.trimEnd()).filter((l) => l.trim() !== "");
const others = (text: string) => { const { mcp_servers: s = {}, ...rest } = Bun.TOML.parse(text.replace(/^\ufeff/u, "")) as any; const { ownmcp: o, ...servers } = s; return { rest: JSON.stringify([servers, rest]), own: o }; };
const counts: Record<string, number> = {};
const count = (key: string) => { counts[key] = (counts[key] ?? 0) + 1; };
let shown: Record<string, number> = {};
const bad = (kind: string, seed: number, detail: object) => { count(`BAD ${kind}`); shown[kind] = (shown[kind] ?? 0) + 1; if (shown[kind]! <= 6) console.log("BAD", kind, seed, JSON.stringify(detail)); };

const tagged = (o: any) => ("ok" in o ? `${o.ok.state}${o.ok.reason ? `/${o.ok.reason}` : ""}${o.ok.changed ? "/changed" : ""}` : `error/${o.error._tag}`);

const one = async (seed: number) => {
  const r = rng(seed);
  const where: Root = real("fz");
  const home = path.join(where.root, "home");
  try {
    const file = fileOf(where, "codex-cli");
    let text = make(r, where.command, installationOf(where));
    put(file, text);
    if ((await listed(home)).exit !== 0) return count("invalid before");
    try { others(text); } catch { const o = await using(where, (c) => c.connect({ client: definition("codex-cli"), profile: "default" })); return count(`bun cannot parse -> ${"failure" in o ? "refused" : "?"}`); }
    const steps = [["connect", "default"], ["connect", "work"], ["undo", ""]] as const;
    for (const [kind, profile] of steps) {
      const before = bytesOf(file)!;
      const result = outcomeOf(await using(where, (c): any => (kind === "connect" ? c.connect({ client: definition("codex-cli"), profile }) : c.undo({ client: definition("codex-cli") })))) as any;
      const tag = tagged(result);
      const label = `${kind} ${profile}`.trim();
      count(`${label} -> ${tag}`);
      const after = bytesOf(file)!;
      const detail = { tag, before, after };
      const wrote = ["applied", "removed"].some((s) => tag.startsWith(s));
      if (!wrote && before !== after) bad(`${label} not written but bytes differ`, seed, detail);
      if (tag.includes("changed") || tag.startsWith("unresolved")) bad(`${label} names a change`, seed, { ...detail, result });
      if (!wrote) { if (kind === "connect" && profile === "default" && tag.startsWith("client_managed/existing_file") ) { await stepped(seed, home, file, before, result.ok.step.entry); return; } if (tag.startsWith("client_managed") && !/replacement|shared_file/u.test(tag)) return; continue; }
      const codex = await listed(home);
      if (codex.exit !== 0) { bad(`${label} codex does not start`, seed, { ...detail, err: codex.err }); return; }
      const [a, b] = [others(before), others(after)];
      if (a.rest !== b.rest) bad(`${label} others differ`, seed, detail);
      const [la, lb] = [linesOf(before), linesOf(after)];
      const keep = (ls: string[]) => ls.filter((l) => !ownLine(l));
      const multi = /args\s*=\s*\[\s*$|args = \["[^\]]*$|"""--client/mu.test(before);
      const [ka, kb] = [keep(la), keep(lb).filter((l) => l !== "[mcp_servers]" || la.includes(l))];
      if (!multi && ka.join("\n") !== kb.join("\n")) bad(`${label} lines ${[...ka].sort().join("\n") === [...kb].sort().join("\n") ? "moved" : "lost or changed"}`, seed, { ...detail, lost: ka.filter((l) => !kb.includes(l)), added: kb.filter((l) => !ka.includes(l)) });
      const notes = (t: string) => (t.match(/#.*/gu) ?? []).map((l) => l.trim()).sort().join("\n"); if (notes(before) !== notes(after)) bad(`${label} a comment is lost`, seed, detail);
      if (kind === "connect") {
        const extra = Object.entries(a.own ?? {}).filter(([k]) => k !== "command" && k !== "args");
        if (extra.some(([k, v]) => JSON.stringify(b.own?.[k]) !== JSON.stringify(v))) bad(`${label} own extras lost`, seed, detail);
        if (b.own?.args?.[1] !== profile) bad(`${label} own entry wrong`, seed, detail);
      } else {
        if (b.own !== undefined) bad("undo entry stays", seed, detail);
        if (Object.keys(a.own ?? {}).some((k) => k !== "command" && k !== "args" && !(k === "enabled" && a.own[k] === true) && !(k === "env" && Object.keys(a.own[k]).length === 0))) bad("undo removed more", seed, detail);
        if (after === text) count("undo restores every byte");
      }
    }
  } finally { fs.rmSync(where.root, { recursive: true, force: true }); }
};
const stepped = async (seed: number, home: string, file: string, before: string, entry: string) => {
  fs.writeFileSync(file, `${before}\n\n${entry}`);
  const codex = await listed(home);
  count(`step by hand, codex exit ${codex.exit}`);
  if (codex.exit !== 0) bad("the step by hand breaks the file", seed, { before, entry, err: codex.err });
};
const until = Date.now() + minutes * 60_000;
let next = seed0 * 1_000_000;
await Promise.all(Array.from({ length: lanes }, async () => { while (Date.now() < until) { const s = next++; try { await one(s); } catch (e) { bad("probe threw", s, { e: String(e) }); } } }));
console.log("RESULT", next - seed0 * 1_000_000, JSON.stringify(counts, Object.keys(counts).sort(), 1));
process.exit(0);
