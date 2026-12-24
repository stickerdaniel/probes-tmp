import { dlopen, FFIType as T, ptr } from "bun:ffi";
import fs from "node:fs";

export type Held = { readonly pid: number; readonly image: string; readonly handle: string; readonly inherit: boolean; readonly role: string; readonly pipe: string };

const windowsScanner = (root: number) => {
  const kernel = dlopen("kernel32.dll", {
    OpenProcess: { args: [T.u32, T.i32, T.u32], returns: T.u64 },
    CloseHandle: { args: [T.u64], returns: T.i32 },
    QueryFullProcessImageNameW: { args: [T.u64, T.u32, T.ptr, T.ptr], returns: T.i32 },
    ReadProcessMemory: { args: [T.u64, T.u64, T.ptr, T.u64, T.ptr], returns: T.i32 },
  }).symbols;
  const nt = dlopen("ntdll.dll", {
    NtQuerySystemInformation: { args: [T.u32, T.ptr, T.u32, T.ptr], returns: T.u32 },
    NtQueryInformationProcess: { args: [T.u64, T.u32, T.ptr, T.u32, T.ptr], returns: T.u32 },
    RtlAdjustPrivilege: { args: [T.u32, T.i32, T.i32, T.ptr], returns: T.u32 },
  }).symbols;
  const adjusted = nt.RtlAdjustPrivilege(20, 1, 0, ptr(new Uint8Array(8)));
  if (adjusted !== 0) console.log(`SeDebugPrivilege: status ${adjusted.toString(16)}`);
  const word = (process: bigint, address: bigint) => {
    const out = new BigUint64Array(1);
    return kernel.ReadProcessMemory(process, address, ptr(out), 8n, null) ? (out[0] ?? 0n) : 0n;
  };
  const described = (pid: number) => {
    const process = kernel.OpenProcess(0x0410, 0, pid);
    if (!process) return { image: "?", std: [0n, 0n, 0n] };
    try {
      const name = new Uint16Array(1024);
      const length = Uint32Array.of(1024);
      kernel.QueryFullProcessImageNameW(process, 0, ptr(name), ptr(length));
      const image = Buffer.from(name.buffer, 0, (length[0] ?? 0) * 2).toString("utf16le").split("\\").at(-1) ?? "?";
      const basic = new BigUint64Array(6);
      nt.NtQueryInformationProcess(process, 0, ptr(basic), 48, null);
      const parameters = word(process, (basic[1] ?? 0n) + 0x20n);
      return { image, std: parameters === 0n ? [0n, 0n, 0n] : [word(process, parameters + 0x20n), word(process, parameters + 0x28n), word(process, parameters + 0x30n)] };
    } finally {
      kernel.CloseHandle(process);
    }
  };
  let size = 16 * 1024 * 1024;
  const table = () => {
    for (;;) {
      const buffer = Buffer.alloc(size);
      const status = nt.NtQuerySystemInformation(64, ptr(buffer), size, null);
      if (status === 0xc0000004) {
        size *= 2;
        continue;
      }
      if (status !== 0) throw new Error(`NtQuerySystemInformation ${status.toString(16)}`);
      const count = Number(buffer.readBigUInt64LE(0));
      return Array.from({ length: count }, (_, index) => {
        const at = 16 + index * 40;
        return { object: buffer.readBigUInt64LE(at), pid: Number(buffer.readBigUInt64LE(at + 8)), handle: buffer.readBigUInt64LE(at + 16), attributes: buffer.readUInt32LE(at + 32) };
      });
    }
  };
  const objects = new Map<bigint, string>();
  return (): Held[] => {
    const rows = table();
    if (objects.size === 0) {
      const { std } = described(root);
      ["stdin", "stdout", "stderr"].forEach((name, index) => {
        const found = rows.find((row) => row.pid === root && row.handle === std[index]);
        if (found !== undefined && found.object !== 0n && index > 0) objects.set(found.object, name);
      });
    }
    return rows
      .filter((row) => objects.has(row.object) && row.pid !== process.pid)
      .map((row) => {
        const { image, std } = described(row.pid);
        const role = std.indexOf(row.handle);
        return { pid: row.pid, image, handle: `0x${row.handle.toString(16)}`, inherit: (row.attributes & 2) !== 0, role: role === -1 ? "extra" : (["stdin", "stdout", "stderr"][role] ?? "extra"), pipe: objects.get(row.object) ?? "?" };
      });
  };
};

const linuxScanner = (root: number) => {
  const link = (file: string) => {
    try {
      return fs.readlinkSync(file);
    } catch {
      return "";
    }
  };
  const pipes = new Map([1, 2].map((fd) => [link(`/proc/${root}/fd/${fd}`), fd === 1 ? "stdout" : "stderr"]));
  return (): Held[] =>
    fs.readdirSync("/proc").flatMap((entry) => {
      if (!/^\d+$/u.test(entry) || Number(entry) === process.pid) return [];
      let fds: string[] = [];
      try {
        fds = fs.readdirSync(`/proc/${entry}/fd`);
      } catch {
        return [];
      }
      return fds.flatMap((fd) => {
        const pipe = pipes.get(link(`/proc/${entry}/fd/${fd}`));
        if (pipe === undefined) return [];
        const flags = Number.parseInt(/flags:\s+(\d+)/u.exec(fs.readFileSync(`/proc/${entry}/fdinfo/${fd}`, "utf8"))?.[1] ?? "0", 8);
        return [{ pid: Number(entry), image: link(`/proc/${entry}/exe`).split("/").at(-1) ?? "?", handle: fd, inherit: (flags & 0o2000000) === 0, role: Number(fd) < 3 ? "standard" : "extra", pipe }];
      });
    });
};

const macScanner = (root: number) => {
  const rows = () =>
    Bun.spawnSync(["lsof", "-n", "-P", "-a", "-d", "0-64", "-u", String(process.getuid?.())])
      .stdout.toString()
      .split("\n")
      .map((line) => line.trim().split(/\s+/u))
      .filter((parts) => parts[4] === "PIPE" || parts[4] === "unix");
  const own = rows().filter((parts) => Number(parts[1]) === root);
  const pipes = new Map(own.filter((parts) => /^[12]/u.test(parts[3] ?? "")).map((parts) => [parts[5] ?? "", (parts[3] ?? "").startsWith("1") ? "stdout" : "stderr"]));
  return (): Held[] =>
    rows()
      .filter((parts) => pipes.has(parts[5] ?? "") && Number(parts[1]) !== process.pid)
      .map((parts) => ({ pid: Number(parts[1]), image: parts[0] ?? "?", handle: parts[3] ?? "?", inherit: true, role: /^[012]\D/u.test(parts[3] ?? "") ? "standard" : "extra", pipe: pipes.get(parts[5] ?? "") ?? "?" }));
};

export const scanner = (root: number) => (process.platform === "win32" ? windowsScanner(root) : process.platform === "linux" ? linuxScanner(root) : macScanner(root));
