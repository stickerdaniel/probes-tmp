import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { Credentials, layerFor } from "@ownmcp/mirror/credential";
import { Effect, Layer, Logger, ManagedRuntime } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { closeWindowsOf, shownWindows } from "../../../packages/browser/test/user-windows-win32.ts";

const folder = path.join(homedir(), "ownmcp-dry-run");
const files = path.join(homedir(), "ownmcp-dry-files");
await Bun.$`mkdir -p ${files}`.quiet();
const reads = [
  { tool: "whoami", input: {} },
  { tool: "get_conversation", input: { id: "c-1" } },
  { tool: "list_conversations", input: {} },
  { tool: "get_conversation", input: {}, from: { id: { read: 2, at: ["id"] } } },
  { tool: "get_conversation", input: { id: "no-such-conversation" }, also: [404] },
];
const listOf = (name: string, held: ReadonlyArray<object>) => {
  const at = path.join(files, name);
  writeFileSync(at, JSON.stringify(held));
  return at;
};
const [first, second] = [listOf("first.json", reads), listOf("second.json", reads.slice(0, 1))];

const runtime = ManagedRuntime.make(Layer.merge(layerWith({ ports: { ...fixedPorts, origin: 0 } }), Logger.layer([])));
const { origin } = await runtime.runPromise(FixtureSite);
const values = new Set<string>(["no-such-conversation"]);
const collect = (value: unknown): void => {
  if (typeof value === "string") values.add(value);
  else if (typeof value === "object" && value !== null) for (const inner of Object.values(value)) collect(inner);
};
const requests: Array<string> = [];
let [offered, signedIn] = [false, false];
const signsIn = `<!doctype html><title>Sign in</title><script>fetch("/session", { method: "POST", body: JSON.stringify({ account: "a" }) })</script>`;
const front = Bun.serve({
  hostname: "127.0.0.1",
  port: fixedPorts.origin,
  idleTimeout: 0,
  fetch: async (request) => {
    const url = new URL(request.url);
    requests.push(`${request.method} ${url.pathname}`);
    if (request.method === "GET" && url.pathname === "/" && !offered) {
      offered = true;
      return new Response(signsIn, { headers: { "content-type": "text/html" } });
    }
    const headers = new Headers(request.headers);
    headers.delete("host");
    const body = request.method === "GET" ? undefined : await request.arrayBuffer();
    const reply = await fetch(`${origin}${url.pathname}${url.search}`, { method: request.method, headers, redirect: "manual", ...(body === undefined ? {} : { body }) });
    if (request.method === "POST" && url.pathname === "/session") signedIn = reply.ok;
    if (reply.headers.get("content-type")?.includes("json") === true) collect(await reply.clone().json().catch(() => null));
    return reply;
  },
});

const chromes = () =>
  Bun.spawnSync(["tasklist", "/FI", "IMAGENAME eq chrome.exe", "/FO", "CSV", "/NH"])
    .stdout.toString()
    .split("\n")
    .flatMap((line) => (line.startsWith('"chrome.exe"') ? [Number(line.split('","')[1])] : []));
const machineOf = (file: string) => {
  const bytes = readFileSync(file);
  const machine = bytes.readUInt16LE(bytes.readUInt32LE(0x3c) + 4);
  return machine === 0xaa64 ? "arm64" : machine === 0x8664 ? "x64" : machine.toString(16);
};
const keysNow = () => Bun.spawnSync(["cmdkey", "/list"]).stdout.toString().split("\n").filter((line) => /target|ziel/iu.test(line)).map((line) => line.trim()).toSorted();

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "CI"));
let chrome = "none";
const program = async (...args: ReadonlyArray<string>) => {
  const begun = Date.now();
  const child = Bun.spawn([process.execPath, "apps/engine/test/live-reads.ts", ...args], { env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  let output = "";
  let asked = false;
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder();
    for await (const part of stream) {
      const text = decoder.decode(part, { stream: true });
      output += text;
      process.stdout.write(text);
    }
  };
  const person = async () => {
    while (child.exitCode === null) {
      await Bun.sleep(250);
      if (!output.includes("Sign in in the open window") || !signedIn) continue;
      if (!asked) {
        asked = true;
        const at = Bun.spawnSync(["powershell", "-NoProfile", "-Command", "(Get-Process chrome | Where-Object Path | Select-Object -First 1).Path"]).stdout.toString().trim();
        chrome = at === "" ? "unknown" : machineOf(at);
        await Bun.sleep(1_000);
      }
      const shown = new Set(shownWindows().map(({ owner }) => owner));
      const mine = chromes().filter((pid) => shown.has(pid));
      if (mine.length === 0) return;
      for (const pid of mine) closeWindowsOf(pid);
      await Bun.sleep(1_000);
    }
  };
  await Promise.all([read(child.stdout), read(child.stderr), person()]);
  const code = await child.exited;
  console.log(`[code ${code} after ${Math.round((Date.now() - begun) / 1000)} s]`);
  return { code, output, asked };
};

const app = (["fence", "dispatch", "settings"] as const).map((account) => ({ purpose: "journal", account, generation: "0" }) as const);
const store = await Effect.runPromise(Effect.provide(Effect.map(Credentials, (held) => held), layerFor()));
const bare = keysNow();
await Effect.runPromise(Effect.forEach(app, (ref, index) => store.create(ref, new Uint8Array(32).fill(index + 1))));
const lookups = () => Effect.runPromise(Effect.forEach(app, (ref) => Effect.map(store.lookup(ref), (held) => JSON.stringify(held, (_, value: unknown) => (value instanceof Uint8Array ? Buffer.from(value).toString("hex") : value)))));
const [before, keysBefore] = [await lookups(), keysNow()];

const one = await program("fixtures/site/recipe", folder, first);
const log = existsSync(path.join(folder, "engine.log")) ? readFileSync(path.join(folder, "engine.log"), "utf8") : "";
const two = await program("fixtures/site/recipe", folder, second);
const during = keysNow();
const sent = requests.length;
const three = await program("--forget", "fixtures/site/recipe", folder);
const [after, keysAfter] = [await lookups(), keysNow()];
const text = `${one.output}${two.output}${three.output}`;
const leaked = [...values].filter((value) => value.length > 2 && (text.includes(value) || log.includes(value)));

const result = {
  engine: process.arch,
  machine: process.env["PROCESSOR_ARCHITEW6432"] ?? process.env["PROCESSOR_ARCHITECTURE"],
  chrome,
  codes: [one.code, two.code, three.code],
  asked: [one.asked, two.output.includes("Sign in in the open window")],
  reads: [/All 5 reads are done\./u.test(one.output), /All 1 reads are done\./u.test(two.output)],
  values: values.size,
  leaked: leaked.length,
  logLines: log.split("\n").length - 1,
  keysAdded: during.length - keysBefore.length,
  forget: { requests: requests.length - sent, folder: existsSync(folder), keys: JSON.stringify(keysAfter) === JSON.stringify(keysBefore), app: JSON.stringify(after) === JSON.stringify(before) },
};
console.log(`RESULT ${JSON.stringify(result)}`);
await Effect.runPromise(Effect.forEach(app, (ref) => store.remove(ref)));
console.log(`clean ${JSON.stringify(keysNow()) === JSON.stringify(bare)}`);
front.stop(true);
await runtime.dispose();
const right = result.codes.every((code) => code === 0) && result.reads.every(Boolean) && result.leaked === 0 && result.keysAdded > 0 && result.forget.requests === 0 && !result.forget.folder && result.forget.keys && result.forget.app;
console.log(right ? "DRY RUN PASSED" : "DRY RUN FAILED");
process.exit(right ? 0 : 1);
