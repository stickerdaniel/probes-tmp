import fs from "node:fs";
import path from "node:path";
import { localClients } from "@ownmcp/actions/clients";
import { Effect } from "effect";
import { buildEngine, isolatedEnvironment, july, requestLines, run, startDaemon } from "./harness.ts";
import { buildLaunchers } from "../build.ts";
import { copiesOf } from "../src/clients/layer.ts";
import { writerIn } from "../src/clients/programs.ts";
import { system } from "../src/system.ts";
import { dropRestoreRight } from "./ordinary-rights.ts";
import { connectIn, definition, destinationIn, installationOf, type Outcome, privateOnWindows, type Root, rootIn, undoIn } from "./configurator-fixture.ts";

const rounds = Number(process.env["ROUNDS"] ?? "20");
const folder = process.env["VENDOR_BIN"] ?? "";
const other = "abcdefghijklmnopqrstuvwxyz";
const results = new Map<string, { passed: number; failed: number; ms: number[]; first?: string }>();

const check = (name: string, passed: boolean, ms: number, detail: () => unknown) => {
  const held = results.get(name) ?? { passed: 0, failed: 0, ms: [] };
  held[passed ? "passed" : "failed"] += 1;
  held.ms.push(Math.round(ms));
  if (!passed && held.first === undefined) held.first = JSON.stringify(detail());
  results.set(name, held);
};

const timed = async (work: Promise<Outcome>) => {
  const began = performance.now();
  const outcome = await work;
  return { outcome, ms: performance.now() - began, state: "ok" in outcome ? Reflect.get(Object(outcome.ok), "state") : outcome.error._tag, reason: "ok" in outcome ? Reflect.get(Object(outcome.ok), "reason") : undefined, changed: "ok" in outcome ? Reflect.get(Object(outcome.ok), "changed") : undefined };
};

const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined);

const ids = ["claude-code", "codex-cli"] as const;
type Id = (typeof ids)[number];

const plain = {
  "claude-code": `${JSON.stringify({ numStartups: 3, projects: { "/x": { mcpServers: { own: { command: "p" } } } }, mcpServers: { other: { type: "stdio", command: "x", args: ["a b"], env: { KEY: "v" } }, third: { type: "http", url: "https://example.com/mcp", headers: { A: "b" } } } }, null, 2)}\n`,
  "codex-cli": `model = "m"\nsince = 2026-01-01T00:00:00Z\n\n# about other\n[mcp_servers.other]\ncommand = "x"\nargs = ["a b"]\n\n[mcp_servers.other.env]\nKEY = "v"\n\n# about tools\n[tools]\nweb_search = true\n`,
};

const settingsOf = (id: Id, text: string) => (id === "claude-code" ? JSON.parse(text) : JSON.parse(JSON.stringify(Bun.TOML.parse(text))));
const tableOf = (id: Id) => (id === "claude-code" ? "mcpServers" : "mcp_servers");
const othersOf = (id: Id, text: string | undefined) => {
  const settings = settingsOf(id, text ?? (id === "claude-code" ? "{}" : ""));
  const { ownmcp: _, ...entries } = settings[tableOf(id)] ?? {};
  return JSON.stringify(id === "claude-code" ? entries : { ...settings, mcp_servers: entries });
};
const ownOf = (id: Id, text: string | undefined) => (text === undefined ? undefined : settingsOf(id, text)[tableOf(id)]?.ownmcp);

const args = (profile: string, installation: string) => ["--client-profile", profile, "--installation", installation];
const withOwn = (id: Id, command: string, given: string[]) => {
  if (id === "codex-cli") return `${plain[id]}\n[mcp_servers.ownmcp]\ncommand = ${JSON.stringify(command)}\nargs = ${JSON.stringify(given)}\n`;
  const settings = JSON.parse(plain[id]);
  settings.mcpServers.ownmcp = { type: "stdio", command, args: given, env: {} };
  return `${JSON.stringify(settings, null, 2)}\n`;
};

const placed = (id: Id, text?: (where: Root) => string) => {
  const base = rootIn("vendor-real", (root) => (system === "win32" ? { CODEX_HOME: path.join(root, "home", ".codex") } : {}));
  const where = { ...base, surroundings: { ...base.surroundings, loginPath: [folder] } };
  const file = destinationIn(where, definition(id));
  if (text !== undefined) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text(where));
  }
  return { where, file };
};

const onlyVendor = { qualifies: (_: unknown, operation: string) => Effect.succeed(operation === "vendorWrite") };

const right = (id: Id, where: Root, text: string | undefined) => {
  const own = ownOf(id, text);
  return own?.command === where.command && JSON.stringify(own?.args) === JSON.stringify(args("default", installationOf(where)));
};

const programs = Object.fromEntries(ids.map((id) => {
  const { where } = placed(id);
  return [id, copiesOf(system, where.surroundings, definition(id)).map((copy) => copy.replace(folder, "<bin>"))];
}));
const versions = await Promise.all(ids.map(async (id) => {
  const { where } = placed(id);
  const [program = ""] = copiesOf(system, where.surroundings, definition(id));
  return (await run([program, "--version"])).stdout.trim();
}));
console.log(JSON.stringify({ system, programs, versions }));

for (let round = 0; round < rounds; round += 1)
  for (const id of ids) {
    const { where, file } = placed(id, () => plain[id]);
    const others = othersOf(id, plain[id]);
    const same = () => othersOf(id, read(file)) === others;
    const first = await timed(connectIn(where, id, onlyVendor));
    check(`${id} connect`, first.state === "applied" && first.changed === undefined && right(id, where, read(file)) && same(), first.ms, () => first);
    const again = await timed(connectIn(where, id, onlyVendor));
    check(`${id} connect again`, again.state === "already_registered" && same(), again.ms, () => again);
    const undone = await timed(undoIn(where, id, onlyVendor));
    check(`${id} undo`, undone.state === "removed" && undone.changed === undefined && ownOf(id, read(file)) === undefined && same(), undone.ms, () => undone);
    if (id === "codex-cli") check(`${id} undo leaves the bytes as before`, read(file) === plain[id], 0, () => read(file));
    const twice = await timed(undoIn(where, id, onlyVendor));
    check(`${id} undo again`, twice.state === "removed" && same(), twice.ms, () => twice);

    for (const [name, given] of [["another installation", () => args("default", other)], ["another profile", (at: Root) => args("work", installationOf(at))]] as const) {
      const old = placed(id, (at) => withOwn(id, at.command, given(at)));
      const replaced = await timed(connectIn(old.where, id, onlyVendor));
      check(`${id} outdated entry of ${name}`, replaced.state === "applied" && replaced.changed === undefined && right(id, old.where, read(old.file)) && othersOf(id, read(old.file)) === others, replaced.ms, () => replaced);
    }

    const theirs = placed(id, () => withOwn(id, "/usr/bin/other", ["serve"]));
    const bytes = read(theirs.file);
    const refused = await timed(connectIn(theirs.where, id, onlyVendor));
    const kept = await timed(undoIn(theirs.where, id, onlyVendor));
    check(`${id} foreign entry`, refused.state === "NameInUse" && kept.state === "ClientRegistrationChanged" && read(theirs.file) === bytes, refused.ms, () => [refused, kept]);

    const missing = placed(id);
    const made = await timed(connectIn(missing.where, id, onlyVendor));
    const gone = await timed(undoIn(missing.where, id, onlyVendor));
    check(`${id} missing file`, made.state === "applied" && gone.state === "removed" && ownOf(id, read(missing.file)) === undefined, made.ms, () => [made, gone, fs.existsSync(path.dirname(missing.file))]);

    const broken = placed(id, () => "{ [");
    const invalid = await timed(connectIn(broken.where, id, onlyVendor));
    check(`${id} broken file`, invalid.state === "InvalidConfig" && read(broken.file) === "{ [", invalid.ms, () => invalid);
  }

const layouts: Record<string, (own: string) => string> = {
  "directly above ours": (own) => `[mcp_servers.other]\ncommand = "x"\n# belongs to other\n${own}`,
  "above ours with a blank line": (own) => `[mcp_servers.other]\ncommand = "x"\n# belongs to other\n\n${own}`,
  "below ours": (own) => `${own}\n# belongs to other\n[mcp_servers.other]\ncommand = "x"\n`,
  "at the end": (own) => `${own}# belongs to the file\n`,
  "in the table": (own) => `[mcp_servers]\n# belongs to other\nother = { command = "x" }\nownmcp = { ${own.split("\n").slice(1, 3).join(", ")} }\n`,
};
for (const [name, text] of Object.entries(layouts)) {
  const { where, file } = placed("codex-cli", (at) => text(`[mcp_servers.ownmcp]\ncommand = ${JSON.stringify(at.command)}\nargs = ${JSON.stringify(args("default", installationOf(at)))}\n`));
  const undone = await timed(undoIn(where, "codex-cli", onlyVendor));
  check(`codex-cli comment ${name}: ${undone.state}`, (read(file) ?? "").includes("# belongs to"), undone.ms, () => read(file));
}

const above = { "nothing": "", "a blank line": "\n", "a comment": "# note\n", "both": "\n# note\n" };
const lines = (at: Root, profile: string) => [`command = ${JSON.stringify(at.command)}`, `args = ${JSON.stringify(args(profile, installationOf(at)))}`];
const tail = "\n[tools]\nweb = true\n";
const others2 = '[mcp_servers.other]\ncommand = "x"\n\n';
type Form = (a: string, own: string[]) => string;
const without: Record<string, Form> = {
  "all inline": (a) => `model = "m"\n${a}mcp_servers = { other = { command = "x" } } # tail\n${tail}`,
  "all inline first": (a) => `${a}mcp_servers = { other = { command = "x" } }\nmodel = "m"\n`,
  "empty inline": (a) => `model = "m"\n${a}mcp_servers = {} # tail\n${tail}`,
  "dotted at the top beside a header": (a) => `${a}mcp_servers.other.command = "x"\n\n[mcp_servers.third]\ncommand = "y"\n${tail}`,
  "dotted at the top": (a) => `model = "m"\n${a}mcp_servers.other = { command = "x" } # tail\n${tail}`,
  "dotted deep at the top": (a) => `model = "m"\n${a}mcp_servers.other.command = "x" # tail\nmcp_servers.other.env.K = "v"\n${tail}`,
  "table with inline": (a) => `model = "m"\n[mcp_servers] # head\n${a}other = { command = "x", env = { K = "v" } } # tail\n${tail}`,
  "table with dotted": (a) => `model = "m"\n[mcp_servers]\n${a}other.command = "x" # tail\n${tail}`,
  "other with inline env": (a) => `model = "m"\n[mcp_servers.other]\ncommand = "x"\n${a}env = { K = "v" } # tail\n${tail}`,
  "unrelated inline": (a) => `model = "m"\n${a}tools = { web = true } # tail\n\n[mcp_servers.other]\ncommand = "x"\n`,
};
const withOurs: Record<string, Form> = {
  "own plain": (a, own) => `${others2}[mcp_servers.ownmcp]\n${own.join("\n")}\n${a}${tail}`,
  "own with inline env": (a, own) => `${others2}[mcp_servers.ownmcp]\n${own.join("\n")}\n${a}env = { K = "v" } # tail\n${tail}`,
  "own with env table": (a, own) => `${others2}[mcp_servers.ownmcp]\n${own.join("\n")}\n\n${a}[mcp_servers.ownmcp.env]\nK = "v" # tail\n${tail}`,
  "own with array": (a, own) => `${others2}[mcp_servers.ownmcp]\n${own.join("\n")}\n${a}enabled_tools = ["t"] # tail\n${tail}`,
  "own with plain array": (_, own) => `${others2}[mcp_servers.ownmcp]\n${own.join("\n")}\nenabled_tools = ["t"]\n${tail}`,
  "own in all inline": (a, own) => `${a}mcp_servers = { other = { command = "x" }, ownmcp = { ${own.join(", ")} } } # tail\n${tail}`,
  "own in all inline with env": (a, own) => `${a}mcp_servers = { ownmcp = { ${own.join(", ")}, env = { K = "v" } }, other = { command = "x" } } # tail\n${tail}`,
  "own dotted at the top": (a, own) => `${a}${own.map((line) => `mcp_servers.ownmcp.${line}`).join("\n")}\nmcp_servers.other.command = "x"\n${tail}`,
  "own dotted in table": (_, own) => `[mcp_servers]\n${own.map((line) => `ownmcp.${line}`).join("\n")}\nother.command = "x"\n${tail}`,
  "own inline in table": (a, own) => `[mcp_servers]\nother = { command = "x" }\n${a}ownmcp = { ${own.join(", ")} } # tail\n${tail}`,
  "own comment inside": (a, [command = "", given = ""]) => `${others2}[mcp_servers.ownmcp]\n${a}${command}\n# mine\n${given}\n${tail}`,
};
const codexCopy = copiesOf(system, placed("codex-cli").where.surroundings, definition("codex-cli"))[0] ?? "";
const starts = async (where: Root, file: string) => (await run([codexCopy, "mcp", "list"], { env: { ...isolatedEnvironment(), HOME: path.join(where.root, "home"), USERPROFILE: path.join(where.root, "home"), CODEX_HOME: path.dirname(file) }, cwd: where.root })).exitCode === 0;
const homeOf = (where: Root, file: string) => ({ env: { ...isolatedEnvironment(), HOME: path.join(where.root, "home"), USERPROFILE: path.join(where.root, "home"), CODEX_HOME: path.dirname(file) }, cwd: where.root });
const followed = async (where: Root, file: string, outcome: Outcome) => {
  const { kind, key, entry, command } = Object(Reflect.get(Object("ok" in outcome ? outcome.ok : undefined), "step"));
  const text = read(file) ?? "";
  if (command !== undefined) return void (await run([codexCopy, ...command.slice(1)], homeOf(where, file)));
  if (key.endsWith(".args")) return fs.writeFileSync(file, text.replace(/\[[^\]]*"--client-profile"[^\]]*\]/u, () => entry.trim()));
  fs.writeFileSync(file, kind === "add" ? `${text}\n${entry}` : text.replace(/^\[mcp_servers\.ownmcp(?:\.[^\]]*)?\][^\n]*\n(?:(?!\[)[^\n]*\n)*/gmu, ""));
};
const survives = async (name: string, text: (at: Root) => string, act: (at: Root) => Promise<Outcome>) => {
  const { where, file } = placed("codex-cli", text);
  const before = read(file) ?? "";
  const began = await starts(where, file);
  const done = await timed(act(where));
  const after = read(file) ?? "";
  const ours = [...lines(where, "default"), ...lines(where, "work"), "[mcp_servers.ownmcp]"];
  const lost = before.split("\n").filter((line) => line.trim() !== "" && !ours.includes(line) && !after.split("\n").includes(line));
  check(`codex-cli form ${name}: ${done.state}`, began && (await starts(where, file)) && lost.length === 0 && done.changed === undefined && (done.state !== "client_managed" || name.includes(" and ") || after === before), done.ms, () => ({ done, before, after, lost, began }));
  if (done.state !== "client_managed") return;
  await followed(where, file, done.outcome);
  const last = read(file) ?? "";
  const own = ownOf("codex-cli", last);
  const kept = Object.entries(ownOf("codex-cli", after) ?? {}).every(([key, value]) => key === "args" || JSON.stringify(own?.[key]) === JSON.stringify(value));
  check(`codex-cli step after ${name}`, (await starts(where, file)) && othersOf("codex-cli", last) === othersOf("codex-cli", after) && (Reflect.get(Object(done.outcome), "ok").step.kind === "add" ? right("codex-cli", where, last) && kept : own === undefined), 0, () => ({ step: Reflect.get(Object(done.outcome), "ok").step, before, last }));
};
for (const a of Object.values(above)) {
  for (const [name, form] of Object.entries(without)) {
    await survives(`${name}, connect`, () => form(a, []), (at) => connectIn(at, "codex-cli", onlyVendor));
    await survives(`${name}, connect of the desktop app`, () => form(a, []), (at) => connectIn(at, "codex-desktop", onlyVendor));
    await survives(`${name}, connect without a pass`, () => form(a, []), (at) => connectIn(at, "codex-cli", { qualifies: () => Effect.succeed(false) }));
    await survives(`${name}, connect and undo`, () => form(a, []), async (at) => (await connectIn(at, "codex-cli", onlyVendor), undoIn(at, "codex-cli", onlyVendor)));
  }
  for (const [name, form] of Object.entries(withOurs)) {
    await survives(`${name}, change of profile`, (at) => form(a, lines(at, "work")), (at) => connectIn(at, "codex-cli", onlyVendor));
    await survives(`${name}, change of profile and undo`, (at) => form(a, lines(at, "work")), async (at) => (await connectIn(at, "codex-cli", onlyVendor), undoIn(at, "codex-cli", onlyVendor)));
    await survives(`${name}, undo without a pass`, (at) => form(a, lines(at, "default")), (at) => undoIn(at, "codex-cli", { qualifies: () => Effect.succeed(false) }));
    await survives(`${name}, change of profile without a pass`, (at) => form(a, lines(at, "work")), (at) => connectIn(at, "codex-cli", { qualifies: () => Effect.succeed(false) }));
    await survives(`${name}, undo`, (at) => form(a, lines(at, "default")), (at) => undoIn(at, "codex-cli", onlyVendor));
  }
}

if (system === "win32") dropRestoreRight();
const icacls = (...given: string[]) => Bun.spawnSync(["icacls", ...given]).stdout.toString();
const user = process.env["USERNAME"] ?? "";
type Lock = readonly [string, (file: string) => unknown, (file: string) => unknown];
const locks: ReadonlyArray<Lock> = [
  ["read-only", (file) => fs.chmodSync(file, 0o444), (file) => fs.chmodSync(file, 0o666)],
  ...(system === "win32" ? ([["denied by ACL", (file) => icacls(file, "/deny", `${user}:(WD,AD)`), (file) => icacls(file, "/remove:d", user)], ["read-only by ACL", (file) => icacls(file, "/inheritance:r", "/grant:r", `${user}:(R)`, "/remove:g", "*S-1-5-32-544"), (file) => icacls(file, "/grant:r", `${user}:F`)]] satisfies ReadonlyArray<Lock>) : []),
  ...(system === "darwin" ? ([["locked in the Finder", (file) => Bun.spawnSync(["chflags", "uchg", file]), (file) => Bun.spawnSync(["chflags", "nouchg", file])], ["denied by ACL", (file) => Bun.spawnSync(["chmod", "+a", `${process.env["USER"] ?? ""} deny write,append`, file]), (file) => Bun.spawnSync(["chmod", "-N", file])]] satisfies ReadonlyArray<Lock>) : []),
];
const rightsOf = (file: string) => (system === "win32" ? icacls(file) : system === "darwin" ? Bun.spawnSync(["ls", "-lOe", file]).stdout.toString() : String(fs.statSync(file).mode));
for (const id of ids)
  for (const [name, lock, unlock] of locks) {
    const { where, file } = placed(id, () => plain[id]);
    lock(file);
    const rights = rightsOf(file);
    const connected = await timed(connectIn(where, id, onlyVendor));
    const kept = read(file) === plain[id] && rightsOf(file) === rights;
    unlock(file);
    await connectIn(where, id, onlyVendor);
    const written = read(file);
    lock(file);
    const again = rightsOf(file);
    const undone = await timed(undoIn(where, id, onlyVendor));
    check(`${id} ${name} file`, connected.state === "client_managed" && kept && undone.state === "client_managed" && read(file) === written && written !== plain[id] && rightsOf(file) === again, connected.ms, () => [connected, undone, rights]);
    unlock(file);
  }

if (system !== "win32")
  for (const id of ids) {
    const { where, file } = placed(id);
    const kept = path.join(where.root, "dotfiles");
    fs.writeFileSync(kept, plain[id]);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.symlinkSync(kept, file);
    const linked = await timed(connectIn(where, id, onlyVendor));
    check(`${id} linked file`, linked.state === "applied" && fs.lstatSync(file).isSymbolicLink() && right(id, where, read(kept)), linked.ms, () => [linked, fs.lstatSync(file).isSymbolicLink()]);
  }

if (system === "win32") {
  const { root } = rootIn("vendor-windows");
  const source = path.join(root, "hang.ts");
  const pids = path.join(root, "pids");
  fs.writeFileSync(source, `import fs from "node:fs"; fs.appendFileSync(${JSON.stringify(pids)}, process.pid + "\\n"); if (process.env.NESTED === undefined) Bun.spawn([process.execPath], { env: { ...process.env, NESTED: "1" } }); await Bun.sleep(60000);`);
  const exe = path.join(root, "hang.exe");
  await run([process.execPath, "build", "--compile", source, "--outfile", exe], { timeoutMs: 120_000 });
  const began = performance.now();
  await Effect.runPromise(writerIn(() => [exe], process.env)(definition("claude-code"), { file: "", launch: undefined, expected: undefined, until: Date.now() + 5000 }));
  const took = performance.now() - began;
  const started = (read(pids) ?? "").trim().split("\n");
  const listed = (await run(["tasklist", "/FO", "CSV", "/NH"])).stdout;
  check("a program that hangs ends with the one it started", started.length === 2 && took < 15_000 && started.every((pid) => !listed.includes(`"${pid}"`)), took, () => started);

  const lone = path.join(root, "lone");
  fs.mkdirSync(lone);
  fs.writeFileSync(path.join(lone, "claude.cmd"), `@echo off\r\necho x> "${path.join(root, "started")}"\r\necho 2.1.358 (Claude Code)\r\n`);
  const { where, file } = placed("claude-code", () => plain["claude-code"]);
  const alone = await timed(connectIn({ ...where, surroundings: { ...where.surroundings, loginPath: [lone] } }, "claude-code", onlyVendor));
  check("claude.cmd without a program behind it is not started and gives the step", alone.state === "client_managed" && read(file) === plain["claude-code"] && !fs.existsSync(path.join(root, "started")), alone.ms, () => alone);
}

const chain = async () => {
  const { root } = rootIn("vendor-chain");
  privateOnWindows(root);
  const at = (name: string) => {
    const directory = path.join(root, name);
    fs.mkdirSync(directory, { recursive: true });
    return directory;
  };
  const bin = at(path.join("Own MCP", "bin"));
  const engine = await buildEngine(bin);
  const [, stdio = ""] = await buildLaunchers(bin);
  const home = at("home");
  const inherited = isolatedEnvironment();
  const name = Object.keys(inherited).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
  const env = { ...inherited, HOME: home, USERPROFILE: home, ...(system === "win32" ? { CODEX_HOME: at(path.join("home", ".codex")) } : {}), LOCALAPPDATA: at("local"), APPDATA: at("roaming"), [name]: [folder, inherited[name] ?? ""].join(path.delimiter) };
  const daemon = await startDaemon(engine, env, root);
  const cli = async (...words: string[]) => {
    const began = performance.now();
    const { stdout, stderr } = await run([engine, "cli", ...words, "--json"], { env, cwd: root, timeoutMs: 60_000 });
    try {
      return { reply: JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}"), ms: performance.now() - began };
    } catch {
      return { reply: { stdout, stderr }, ms: performance.now() - began };
    }
  };
  const command = fs.realpathSync.native(stdio);
  for (const id of ids) {
    const file = path.join(home, ...(id === "claude-code" ? [".claude.json"] : [".codex", "config.toml"]));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, plain[id]);
    const first = await cli("client", "connect", "--client", id);
    check(`${id} installed engine: connect`, first.reply.state === "applied" && ownOf(id, read(file))?.command === command && othersOf(id, read(file)) === othersOf(id, plain[id]), first.ms, () => [first, read(file)]);
    const list = await cli("client", "list");
    const profile = list.reply.profiles?.find((each: { readonly id: string }) => each.id === id);
    check(`${id} installed engine: the profile is unused after the own test`, profile !== undefined && profile.usedAt === undefined, list.ms, () => list);
    const again = await cli("client", "connect", "--client", id);
    check(`${id} installed engine: connect again`, again.reply.state === "already_registered", again.ms, () => again);
    const entry = ownOf(id, read(file));
    const reaches = async () => {
      const began = performance.now();
      try {
        const session = await july.connect({ command: entry.command, args: entry.args, env, cwd: root });
        try {
          const answer = await session.callTool("ownmcp_status_show", {});
          return { reply: answer.structuredContent === undefined ? "refused" : "served", ms: performance.now() - began };
        } finally {
          await session.close();
        }
      } catch {
        const { stdout } = await run([entry.command, ...entry.args], { env, cwd: root, stdin: requestLines(["tools/list"]) });
        return { reply: stdout.includes("AssistantDisconnected (assistant_disconnected)") ? "refused" : stdout, ms: performance.now() - began };
      }
    };
    const rights = async () => {
      const asked = path.join(root, "asked.json");
      fs.writeFileSync(asked, JSON.stringify({ principal: { entry: "stdio", profile: id } }));
      const { reply } = await cli("client", "access", "--input", asked);
      if (reply.grant === undefined) throw new Error(JSON.stringify(reply));
      return JSON.stringify(reply.grant);
    };
    const before = { session: await reaches(), rights: await rights() };
    const undone = await cli("client", "undo", "--client", id);
    const closed = await reaches();
    check(`${id} installed engine: the undo ends the access`, before.session.reply === "served" && closed.reply === "refused", closed.ms, () => [before, closed]);
    check(`${id} installed engine: undo`, undone.reply.state === "removed" && ownOf(id, read(file)) === undefined, undone.ms, () => undone);
    const twice = await cli("client", "undo", "--client", id);
    check(`${id} installed engine: undo again`, twice.reply.state === "removed", twice.ms, () => twice);
    fs.renameSync(command, `${command}.away`);
    const listedNow = async () => (await cli("client", "list")).reply.profiles?.find((each: { readonly id: string }) => each.id === id)?.disconnected;
    const silent = await cli("client", "connect", "--client", id);
    check(`${id} installed engine: a missing ownmcp-stdio leaves the file`, ownOf(id, read(file)) === undefined && silent.reply.error?._tag !== undefined, silent.ms, () => silent);
    check(`${id} installed engine: the failed connect leaves the access ended`, (await listedNow()) === true, 0, () => silent);
    fs.renameSync(`${command}.away`, command);
    const back = await cli("client", "connect", "--client", id);
    const again2 = await reaches();
    check(`${id} installed engine: connect again gives the access back with its rights`, back.reply.state === "applied" && again2.reply === "served" && (await rights()) === before.rights && (await listedNow()) === undefined && othersOf(id, read(file)) === othersOf(id, plain[id]), back.ms, () => [back, again2, before]);
  }
  await daemon.stop();
};
if (process.env["CHAIN"] === "yes") await chain().catch((error: unknown) => check("installed engine", false, 0, () => String(error)));

let failed = 0;
for (const [name, { passed, failed: bad, ms, first }] of results) {
  failed += bad;
  const sorted = ms.toSorted((a, b) => a - b);
  console.log(`${bad === 0 ? "pass" : "FAIL"} ${name}: ${passed} of ${passed + bad}, median ${sorted[Math.floor(sorted.length / 2)]} ms, longest ${sorted.at(-1)} ms${first === undefined ? "" : `\n     ${first}`}`);
}
console.log(`${localClients.length} programs known, ${failed} failures`);
process.exit(failed === 0 ? 0 : 1);
