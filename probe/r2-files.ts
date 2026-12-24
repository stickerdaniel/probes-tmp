import { test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { Effect } from "effect";
import { bytesOf, type Root, rootIn } from "./configurator-fixture.ts";
import { device, fileOf, profilesOf, put, short } from "./r2-lib.ts";
type Id = "claude-code" | "codex-cli";
const T = "MARKER-7f3a9c";
const bin = process.env["PROBE_BIN"]!;
const win = process.platform === "win32";
const on = (label: string): Root => { const where = rootIn(label, (root) => (win ? { CODEX_HOME: path.join(root, "codex home") } : {})); return { ...where, surroundings: { ...where.surroundings, loginPath: [bin] } }; };
const base = { "claude-code": `{"mcpServers":{"other":{"command":"x","env":{"K":"${T}"}}}}`, "codex-cli": `# note\n[mcp_servers.other]\ncommand = "x"\nenv = { K = "${T}" }\n\n# end\n` };
const sh = (...args: string[]) => { const r = Bun.spawnSync(args); if (r.exitCode !== 0) console.log("SH", args.join(" "), r.exitCode, r.stderr.toString().slice(0, 200), r.stdout.toString().slice(0, 200)); };
const user = process.env["USERNAME"] ?? process.env["USER"] ?? "";
type Way = [string, (file: string) => void, (file: string) => void];
const none: Way = ["plain", () => {}, () => {}];
const ways: Way[] = win
  ? [none, ["attrib +R file", (f) => sh("attrib", "+R", f), (f) => sh("attrib", "-R", f)], ["attrib +R folder", (f) => sh("attrib", "+R", path.dirname(f)), (f) => sh("attrib", "-R", path.dirname(f))], ["ACL denies write data", (f) => sh("icacls", f, "/deny", `${user}:(WD,AD)`), (f) => sh("icacls", f, "/remove:d", user)], ["ACL grants read only", (f) => { sh("icacls", f, "/inheritance:r", "/grant:r", `${user}:(R)`); }, (f) => sh("icacls", f, "/grant:r", `${user}:F`)]]
  : [none, ["0400", (f) => fs.chmodSync(f, 0o400), (f) => fs.chmodSync(f, 0o600)], ["0444", (f) => fs.chmodSync(f, 0o444), (f) => fs.chmodSync(f, 0o600)], ["0644", (f) => fs.chmodSync(f, 0o644), () => {}], ["link to a 0400 file", (f) => { const t = path.join(path.dirname(f), "target"); fs.renameSync(f, t); fs.symlinkSync(t, f); fs.chmodSync(t, 0o400); }, (f) => fs.chmodSync(f, 0o600)], ["relative link", (f) => { const d = path.join(path.dirname(f), "dot"); fs.mkdirSync(d); fs.renameSync(f, path.join(d, "t")); fs.symlinkSync("dot/t", f); }, () => {}],
    ["closed folder", (f) => fs.chmodSync(path.dirname(f), 0o500), (f) => fs.chmodSync(path.dirname(f), 0o700)],
    ...(process.platform === "darwin" ? [["uchg", (f: string) => sh("chflags", "uchg", f), (f: string) => sh("chflags", "nouchg", f)], ["ACL deny write", (f: string) => sh("chmod", "+a", `${user} deny write,append`, f), (f: string) => sh("chmod", "-N", f)]] as Way[] : [["chattr +i", (f: string) => sh("sudo", "chattr", "+i", f), (f: string) => sh("sudo", "chattr", "-i", f)]] as Way[])];
const filesUnder = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []));
for (const id of ["claude-code", "codex-cli"] as Id[]) for (const [name, close, open] of ways) test(`${id} ${name}`, async () => {
  const where = on("ro"); const file = fileOf(where, id); put(file, base[id]);
  const answers: string[] = [];
  const out = await device(where, (client) => Effect.gen(function* () {
    const save = (r: any) => { answers.push(JSON.stringify(r)); return short(r); };
    close(file); let control = "written"; if (win && name.startsWith("ACL")) { try { fs.appendFileSync(file, ""); fs.writeFileSync(file, base[id]); } catch (e: any) { control = e.code; } console.log("ACL before", Bun.spawnSync(["icacls", file]).stdout.toString().replace(/\s+/gu, " ")); }
    const c = save(yield* Effect.result(client["client connect"]({ client: id }))); const same = bytesOf(file) === base[id]; const profile = (yield* profilesOf(client))[id]; if (win && name.startsWith("ACL")) console.log("ACL after", Bun.spawnSync(["icacls", file]).stdout.toString().replace(/\s+/gu, " "), "a person's own write:", control);
    open(file);
    const c2 = same ? save(yield* Effect.result(client["client connect"]({ client: id }))) : undefined;
    if (name.includes("link") && !name.startsWith("relative")) fs.chmodSync(file, 0o400); else if (!name.startsWith("relative")) close(file);
    const mid = bytesOf(file); const u = save(yield* Effect.result(client["client undo"]({ client: id }))); const sameUndo = bytesOf(file) === mid; open(file);
    return { c, same, profile, c2, u, sameUndo };
  }));
  const copies = filesUnder(where.root).filter((f) => fs.realpathSync(f) !== fs.realpathSync(file) && fs.readFileSync(f).includes(T)).map((f) => path.relative(where.root, f));
  console.log("RESULT", id, name, JSON.stringify(out), "copies", JSON.stringify(copies), "marker in answers", answers.some((a) => a.includes(T)));
}, 60_000);
