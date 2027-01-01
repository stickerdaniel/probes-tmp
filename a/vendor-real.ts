import fs from "node:fs";
import path from "node:path";
import { localClients } from "@ownmcp.dev/actions/clients";
import { Effect } from "effect";
import { buildEngine, isolatedEnvironment, run, startDaemon } from "./harness.ts";
import { buildLaunchers } from "../build.ts";
import { copiesOf } from "../src/clients/layer.ts";
import { writerIn } from "../src/clients/programs.ts";
import { system } from "../src/system.ts";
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

const ids = ["antigravity-cli"] as const;
type Id = (typeof ids)[number];
const plain = { "antigravity-cli": `${JSON.stringify({ more: { deep: [1, "a b"] }, mcpServers: { other: { command: "x", args: ["a b"], env: { KEY: "v" } }, third: { serverUrl: "https://example.com/mcp" } } }, null, 2)}\n` };
const sorted = (value: unknown): unknown => Array.isArray(value) ? value.map(sorted) : typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([key, held]) => [key, sorted(held)])) : value;
const settingsOf = (_: Id, text: string) => JSON.parse(text.trim() === "" ? "{}" : text);
const othersOf = (id: Id, text: string | undefined) => {
  const { mcpServers = {}, ...settings } = settingsOf(id, text ?? "{}");
  const { ownmcp: _, ...entries } = mcpServers;
  return JSON.stringify(sorted({ ...settings, mcpServers: entries }));
};
const ownOf = (id: Id, text: string | undefined) => (text === undefined ? undefined : settingsOf(id, text).mcpServers?.ownmcp);

const args = (profile: string, installation: string) => ["--client-profile", profile, "--installation", installation];
const withOwn = (id: Id, command: string, given: string[]) => {
  const settings = JSON.parse(plain[id]);
  settings.mcpServers.ownmcp = { args: given, command, disabled: false };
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

    const empty = placed(id, () => "");
    const filled = await timed(connectIn(empty.where, id, onlyVendor));
    const filledRight = right(id, empty.where, read(empty.file));
    const emptied = await timed(undoIn(empty.where, id, onlyVendor));
    check(`${id} empty file`, filled.state === "applied" && filledRight && emptied.state === "removed" && ownOf(id, read(empty.file)) === undefined, filled.ms, () => [filled, emptied]);

    const text = '{\n  // mine\n  "mcpServers": { "other": { "command": "x" }, },\n}\n';
    const noted = placed(id, () => text);
    const byHand = await timed(connectIn(noted.where, id, onlyVendor));
    check(`${id} file with a comment`, byHand.state === "client_managed" && read(noted.file) === text, byHand.ms, () => byHand);

    const broken = placed(id, () => "{ [");
    const invalid = await timed(connectIn(broken.where, id, onlyVendor));
    check(`${id} broken file`, invalid.state === "InvalidConfig" && read(broken.file) === "{ [", invalid.ms, () => invalid);
  }

if (system !== "win32")
  for (const id of ids) {
    const { where, file } = placed(id);
    const kept = path.join(where.root, "dotfiles");
    fs.writeFileSync(kept, plain[id]);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.symlinkSync(kept, file);
    const linked = await timed(connectIn(where, id, onlyVendor));
    check(`${id} linked file`, linked.state === "client_managed" && fs.lstatSync(file).isSymbolicLink() && read(kept) === plain[id], linked.ms, () => [linked, fs.lstatSync(file).isSymbolicLink()]);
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
    const file = path.join(home, ".gemini", "config", "mcp_config.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, plain[id]);
    const first = await cli("client", "connect", "--client", id);
    check(`${id} installed engine: connect`, first.reply.state === "applied" && ownOf(id, read(file))?.command === command && othersOf(id, read(file)) === othersOf(id, plain[id]), first.ms, () => [first, read(file)]);
    const list = await cli("client", "list");
    const profile = list.reply.profiles?.find((each: { readonly id: string }) => each.id === id);
    check(`${id} installed engine: the profile is unused after the own test`, profile !== undefined && profile.usedAt === undefined, list.ms, () => list);
    const again = await cli("client", "connect", "--client", id);
    check(`${id} installed engine: connect again`, again.reply.state === "already_registered", again.ms, () => again);
    const undone = await cli("client", "undo", "--client", id);
    check(`${id} installed engine: undo`, undone.reply.state === "removed" && ownOf(id, read(file)) === undefined, undone.ms, () => undone);
    const twice = await cli("client", "undo", "--client", id);
    check(`${id} installed engine: undo again`, twice.reply.state === "removed", twice.ms, () => twice);
    fs.renameSync(command, `${command}.away`);
    const silent = await cli("client", "connect", "--client", id);
    check(`${id} installed engine: a missing ownmcp-stdio leaves the file`, ownOf(id, read(file)) === undefined && silent.reply.error?._tag !== undefined, silent.ms, () => silent);
    fs.renameSync(`${command}.away`, command);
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
