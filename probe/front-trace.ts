import * as ffi from "bun:ffi";
import { Database } from "bun:sqlite";
import fs from "node:fs";

type Mode = { readonly user32?: boolean; readonly hold?: { readonly launch: number; readonly ms: number } };
type Call = (...args: ReadonlyArray<any>) => any;

const home = "C:\\front";
const originals = { append: fs.appendFileSync, read: fs.readFileSync };

const modeOf = (): Mode | undefined => {
  if (process.platform !== "win32" || !process.argv.includes("daemon")) return undefined;
  try {
    return JSON.parse(originals.read(`${home}\\mode.json`, "utf8"));
  } catch {
    return undefined;
  }
};

export const mode = modeOf();

const note = new Uint8Array(new ArrayBuffer(4096));
const view = new DataView(note.buffer);
const encoder = new TextEncoder();
const running: Array<{ readonly name: string; readonly at: number }> = [];
const lines: Array<string> = [];
const file = `${home}\\engine-${process.pid}-${Date.now()}.jsonl`;
const always = /^(CreateProcessW|CreateDesktopW|CloseDesktop|Rm\w+|CreateNamedPipeW first|dlopen .*|hold)$/;
const longerThan = 100;

const written = (name: string, at: number) => {
  view.setUint32(20, encoder.encodeInto(name, note.subarray(64, 1024)).written, true);
  view.setFloat64(24, at, true);
  view.setUint32(16, name === "" ? 0 : 1, true);
};

const before = (name: string) => {
  const at = Date.now();
  running.push({ name, at });
  written(name, at);
};

const after = () => {
  const call = running.pop();
  if (call === undefined) return;
  const now = Date.now();
  view.setUint32(32, encoder.encodeInto(call.name, note.subarray(1024, 2048)).written, true);
  view.setFloat64(40, now, true);
  const outer = running.at(-1);
  written(outer?.name ?? "", outer?.at ?? 0);
  if (now - call.at >= (call.name.startsWith("sqlcipher") ? 20 : longerThan) || always.test(call.name)) lines.push(JSON.stringify({ kind: "call", name: call.name, at: call.at, ms: now - call.at, inside: outer?.name }));
};

export const traced = <A extends Call>(name: string | ((args: ReadonlyArray<any>) => string), call: A): A =>
  mode === undefined
    ? call
    : (((...args: ReadonlyArray<any>) => {
        before(typeof name === "string" ? name : name(args));
        try {
          return call(...args);
        } finally {
          after();
        }
      }) as A);

let pipes = 0;
let launches = 0;

const held = (call: Call): Call => (...args) => {
  const result = call(...args);
  launches += 1;
  if (mode?.hold?.launch === launches) {
    before("hold");
    Bun.sleepSync(mode.hold.ms);
    after();
  }
  return result;
};

export const dlopen: typeof ffi.dlopen = (library, symbols) => {
  if (mode === undefined) return ffi.dlopen(library, symbols);
  const opened = traced(`dlopen ${String(library).split(/[\\/]/).at(-1)}`, ffi.dlopen as Call)(library, symbols);
  const wrapped = Object.fromEntries(
    Object.entries(opened.symbols as Record<string, Call>).map(([name, call]) => {
      if (name === "GetLastError") return [name, call];
      if (name === "CreateNamedPipeW") return [name, traced(() => (pipes++ === 0 ? "CreateNamedPipeW first" : name), call)];
      return [name, name === "CreateProcessW" ? held(traced(name, call)) : traced(name, call)];
    }),
  );
  return { ...opened, symbols: wrapped } as never;
};

const statements = new WeakMap<object, string>();
const statementOf = (value: unknown) => (typeof value === "object" && value !== null ? ` ${statements.get(value) ?? ""}` : "");
const remembered = (statement: unknown, sql: unknown) => {
  if (typeof statement === "object" && statement !== null) statements.set(statement, String(sql).replaceAll(/\s+/g, " ").slice(0, 60));
  return statement;
};

const textOf = (value: unknown) => (typeof value === "string" ? ` ${value.slice(-120)}` : "");

export const tracedAll = <A extends object>(prefix: string, given: A): A =>
  mode === undefined
    ? given
    : (Object.fromEntries(
        Object.getOwnPropertyNames(given).map((name) => {
          const value = (given as Record<string, unknown>)[name];
          if (typeof value !== "function") return [name, value];
          const call = traced((args) => `${prefix}.${name}${name === "prepare" ? textOf(args[1]) : statementOf(args[0])}`, (value as Call).bind(given));
          return [name, name === "prepare" ? (...args: ReadonlyArray<any>) => remembered(call(...args), args[1]) : call];
        }),
      ) as A);

export const tracedFiles = (): typeof fs => {
  if (mode === undefined) return fs;
  const wrapped: Record<string, unknown> = { ...fs };
  for (const [name, value] of Object.entries(fs)) if (name.endsWith("Sync") && typeof value === "function") wrapped[name] = traced((args) => `fs.${name}${textOf(args[0])}`, value as Call);
  wrapped.realpathSync = Object.assign(wrapped.realpathSync as Call, { native: traced((args) => `fs.realpathSync.native${textOf(args[0])}`, fs.realpathSync.native as Call) });
  return wrapped as unknown as typeof fs;
};

if (mode !== undefined) {
  const wrappedStatements = new WeakSet<object>();
  const prototype = Database.prototype as unknown as Record<string, Call>;
  for (const name of ["query", "prepare"]) {
    const original = prototype[name] as Call;
    prototype[name] = function (this: object, ...args: ReadonlyArray<any>) {
      before(`sqlite.${name}${textOf(args[0])}`);
      try {
        const statement = original.apply(this, args as never);
        if (!wrappedStatements.has(statement)) {
          wrappedStatements.add(statement);
          for (const run of ["get", "all", "run", "values"]) {
            const call = statement[run] as Call;
            statement[run] = (...given: ReadonlyArray<any>) => {
              before(`sqlite.${run}${textOf(args[0])}`);
              try {
                return call.apply(statement, given as never);
              } finally {
                after();
              }
            };
          }
        }
        return statement;
      } finally {
        after();
      }
    };
  }
  for (const name of ["exec", "run"]) {
    const original = prototype[name] as Call;
    prototype[name] = function (this: object, ...args: ReadonlyArray<any>) {
      before(`sqlite.${name}${textOf(args[0])}`);
      try {
        return original.apply(this, args as never);
      } finally {
        after();
      }
    };
  }

  const { symbols: own } = ffi.dlopen("kernel32.dll", { GetModuleHandleW: { args: [ffi.FFIType.ptr], returns: ffi.FFIType.u64 } });
  const wideName = Buffer.from("user32.dll\0", "utf16le");
  const hasUser32 = () => own.GetModuleHandleW(ffi.ptr(wideName)) !== 0n;
  let user32 = hasUser32();
  view.setBigUint64(0, 0x544e4f5246n, true);
  view.setFloat64(8, Date.now(), true);
  originals.append(file, `${JSON.stringify({ kind: "start", pid: process.pid, address: Number(ffi.ptr(note)), at: Date.now(), uptime: Math.round(process.uptime() * 1000), user32, mode })}\n`);
  let last = Date.now();
  const beat = setInterval(() => {
    const now = Date.now();
    view.setFloat64(8, now, true);
    if (now - last > 200) lines.push(JSON.stringify({ kind: "lag", at: last, ms: now - last }));
    last = now;
    if (!user32 && hasUser32()) {
      user32 = true;
      lines.push(JSON.stringify({ kind: "user32", at: now }));
    }
    if (lines.length > 0) originals.append(file, `${lines.splice(0).join("\n")}\n`);
  }, 20);
  beat.unref();
}
