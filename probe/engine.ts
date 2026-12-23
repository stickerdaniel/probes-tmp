import { dlopen, FFIType, ptr } from "bun:ffi";

declare const BUILD: string;

type Lookup = { readonly tag: "Found"; readonly key: Uint8Array } | { readonly tag: "Missing" } | { readonly tag: "Unavailable"; readonly cause: string };

const tool = "/usr/bin/security";
const account = "mirror/a/g1";
const security = dlopen("/System/Library/Frameworks/Security.framework/Security", { SecKeychainGetStatus: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.i32 } }).symbols;

const locked = (): string | undefined => {
  const state = new Uint32Array(1);
  const status = security.SecKeychainGetStatus(null, ptr(state));
  if (status !== 0) return `DefaultAbsent ${status}`;
  return ((state[0] ?? 0) & 1) === 0 ? "DefaultLocked" : undefined;
};

const ran = async (words: readonly string[], input?: string) => {
  const child = Bun.spawn([tool, ...words], { stdin: input === undefined ? "ignore" : new Blob([input]), stdout: "pipe", stderr: "ignore", timeout: 5000, env: {} });
  const [text, code] = await Promise.all([child.stdout.text(), child.exited]);
  return { code, text: text.trimEnd() };
};

const lookup = async (service: string): Promise<Lookup> => {
  const cause = locked();
  if (cause !== undefined) return { tag: "Unavailable", cause };
  const { code, text } = await ran(["find-generic-password", "-s", service, "-a", account, "-w"]);
  if (code === 44) return { tag: "Missing" };
  if (code !== 0) return { tag: "Unavailable", cause: `Indeterminate ${code}` };
  return /^[0-9a-f]{64}$/.test(text) ? { tag: "Found", key: Uint8Array.fromHex(text) } : { tag: "Unavailable", cause: "Malformed" };
};

const create = async (service: string, key: Uint8Array): Promise<Lookup> => {
  const cause = locked();
  if (cause !== undefined) return { tag: "Unavailable", cause };
  const { code } = await ran(["-i"], `add-generic-password -s ${service} -a ${account} -w ${key.toHex()}\n`);
  return code === 0 || code === 45 ? lookup(service) : { tag: "Unavailable", cause: `Indeterminate ${code}` };
};

const remove = async (service: string) => (await ran(["delete-generic-password", "-s", service, "-a", account])).code;

const shown = (found: Lookup) => (found.tag === "Found" ? `Found sha256 ${new Bun.CryptoHasher("sha256").update(found.key).digest("hex").slice(0, 16)}` : found.tag === "Missing" ? "Missing" : `Unavailable ${found.cause}`);

const [command = "", service = ""] = Bun.argv.slice(2);
const started = performance.now();
const say = (note: string) => console.log(JSON.stringify({ build: BUILD, step: command, note, ms: Math.round((performance.now() - started) * 10) / 10 }));

if (command === "create") say(shown(await create(service, crypto.getRandomValues(new Uint8Array(32)))));
else if (command === "lookup") say(shown(await lookup(service)));
else if (command === "remove") say(`exit ${await remove(service)}`);
else if (command === "race") {
  const found = await Promise.all(Array.from({ length: 8 }, () => create(service, crypto.getRandomValues(new Uint8Array(32)))));
  say(`${found.length} creators, ${new Set(found.map(shown)).size} distinct answer: ${shown(found[0] ?? { tag: "Missing" })}`);
} else if (command === "secrets-set") {
  await Bun.secrets.set({ service, name: account, value: "0123" });
  say("written");
} else if (command === "secrets-get") say(await Bun.secrets.get({ service, name: account }).then((value) => (value === "0123" ? "key matches" : `value ${value}`), (error) => `error ${error}`));
else process.exit(2);
