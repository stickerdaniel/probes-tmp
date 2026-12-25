import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const beside = (name: string) => path.join(path.dirname(process.execPath), name);
const held = !existsSync(beside("probe-once"));
const delay = Number(process.env["PROBE_DELAY"] ?? (existsSync(beside("probe-delay")) ? readFileSync(beside("probe-delay"), "utf8") : "0"));
if (process.env["PROBE_ONCE"] === "1" || existsSync(beside("probe-delay"))) writeFileSync(beside("probe-once"), "");
if (held) await Bun.sleep(delay);
Bun.spawn([beside("ownmcp-desktop-real.exe"), ...process.argv.slice(2)], { stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true }).unref();
process.exit(0);
