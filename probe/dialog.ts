import { dlopen, FFIType, ptr } from "bun:ffi";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import { Effect, Redacted } from "effect";
import { Credentials } from "../credential.ts";
import { layerDarwin } from "../credential-darwin.ts";
import { lock, newDefaultKeychain, newDefaultOf, privateKeychain, security } from "./keychain.ts";

const script = `ObjC.import("CoreGraphics");
const list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID));
let count = 0;
for (let index = 0; index < list.count; index++) if (ObjC.unwrap(list.objectAtIndex(index).objectForKey("kCGWindowOwnerName")) === "SecurityAgent") count++;
count`;
const dialogs = () => Number(Bun.spawnSync(["osascript", "-l", "JavaScript", "-e", script]).stdout.toString());
const { i32, u64, ptr: pointer } = FFIType;
const own = dlopen("/System/Library/Frameworks/Security.framework/Security", {
  SecKeychainCopyDefault: { args: [pointer], returns: i32 },
  SecKeychainGetPath: { args: [u64, pointer, pointer], returns: i32 },
}).symbols;
const inside = () => {
  const out = new BigUint64Array(1);
  const status = own.SecKeychainCopyDefault(ptr(out));
  if (status !== 0) return `status ${status}`;
  const size = new Uint32Array([1024]);
  const name = Buffer.alloc(1024);
  const read = own.SecKeychainGetPath(out[0] ?? 0n, ptr(size), ptr(name));
  return read === 0 ? path.basename(name.toString("utf8", 0, size[0])) : `status ${read}`;
};
const variant = process.argv[2] ?? "running";
const home = process.env["HOME"] ?? "";
const ref = (account: string) => ({ purpose: "mirror", account, generation: "g1" }) as const;
const key = () => crypto.getRandomValues(new Uint8Array(32));
if (variant === "home") {
  const made = mkdtempSync("/tmp/ownmcp-dialog-");
  await privateKeychain(made);
  console.log(made);
  process.exit(0);
}
if (variant === "change") {
  await newDefaultKeychain(home);
  await lock(home, newDefaultOf(home));
  process.exit(0);
}
const rows: Array<unknown> = [];
const seen = <A>(name: string, work: Effect.Effect<A, never, Credentials>) =>
  Effect.gen(function* () {
    const before = dialogs();
    const started = performance.now();
    const answer = yield* work;
    const ms = Math.round(performance.now() - started);
    const outside = (yield* Effect.promise(() => security(home, "default-keychain"))).stdout.trim();
    rows.push({ name, ms, answer: JSON.stringify(answer, (_, value) => (Redacted.isRedacted(value) ? "key" : value)), dialogs: dialogs() - before, inside: inside(), outside: path.basename(outside.replaceAll('"', "")) });
    Bun.spawnSync(["pkill", "-x", "SecurityAgent"]);
    yield* Effect.sleep("500 millis");
  });
const change = Effect.promise(() => Bun.spawn([process.execPath, import.meta.path, "change"], { env: { ...process.env }, stdout: "inherit", stderr: "inherit" }).exited);
await Effect.runPromise(
  Effect.gen(function* () {
    const credentials = yield* Credentials;
    if (variant === "before") yield* change;
    yield* seen("keyring at the start", credentials.keyring);
    yield* seen("lookup of a new key at the start", credentials.lookup(ref("z")));
    if (variant === "running" || variant === "waiting") {
      if (variant === "running") yield* seen("create the first key", credentials.create(ref("a"), key()));
      yield* change;
    }
    if (variant === "waiting") yield* Effect.sleep("20 seconds");
    yield* seen("keyring after the change", credentials.keyring);
    yield* seen("lookup of a new key after the change", credentials.lookup(ref("b")));
    yield* seen("create a new key after the change", credentials.create(ref("b"), key()));
    yield* seen("lookup of the first key after the change", credentials.lookup(ref("a")));
  }).pipe(Effect.provide(layerDarwin())),
);
console.log(`VARIANT ${variant}`);
for (const row of rows) console.log(JSON.stringify(row));
