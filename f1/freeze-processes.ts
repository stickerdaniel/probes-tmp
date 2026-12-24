import { readdirSync, readFileSync } from "node:fs";
type Row = { pid: number; parent: number; group: number; state: string; args: string };
export const table = (): Row[] =>
  readdirSync("/proc").filter((n) => /^\d+$/.test(n)).flatMap((n) => {
    try {
      const stat = readFileSync(`/proc/${n}/stat`, "utf8"); const f = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      return [{ pid: Number(n), parent: Number(f[1]), group: Number(f[2]), state: f[0]!, args: readFileSync(`/proc/${n}/cmdline`, "utf8").replaceAll("\0", " ") }];
    } catch { return []; }
  });
export const familyOf = (pid: number) => {
  const rows = table(); const found = new Set([pid]);
  for (let size = 0; size !== found.size; ) { size = found.size; for (const r of rows) if (found.has(r.parent) || r.group === pid) found.add(r.pid); }
  return rows.filter((r) => found.has(r.pid));
};
export const networkOf = (pid: number) => familyOf(pid).filter((r) => r.args.includes("network.mojom.NetworkService")).map((r) => r.pid);
export type Scope = "browser" | "all" | "network" | "networkonly" | "page";
export const pagesOf = (pid: number) => familyOf(pid).filter((r) => r.args.includes("--type=renderer") && !r.args.includes("--extension-process")).map((r) => r.pid);
export const membersOf = (pid: number, scope: Scope) => (scope === "browser" ? [pid] : scope === "network" || scope === "networkonly" ? networkOf(pid) : scope === "page" ? pagesOf(pid) : [pid, ...familyOf(pid).map((r) => r.pid).filter((p) => p !== pid)]);
export const signal = (pids: number[], name: "SIGSTOP" | "SIGCONT") => { for (const p of pids) try { process.kill(p, name); } catch {} };
export const running = (pids: number[]) => { const rows = new Map(table().map((r) => [r.pid, r])); return pids.filter((p) => rows.has(p) && rows.get(p)!.state !== "Z"); };
