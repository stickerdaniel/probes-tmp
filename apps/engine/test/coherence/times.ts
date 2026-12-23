import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createSecureServer } from "node:http2";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { BunServices } from "@effect/platform-bun";
import type { Executor, SessionRequest } from "@ownmcp/core/executor";
import { Admitted } from "@ownmcp/core/journal";
import { Context, Effect, Layer, Option, Result, Stream } from "effect";
import { AccountSource, type Enrolled, Recipes } from "../../src/accounts.ts";
import { AccountLease } from "../../src/dispatch.ts";
import { layerChromeLease } from "../../src/lease.ts";
import { certificateIn, probePath, probeSubject } from "./servers.ts";
import { recipeOf, spawnerWith } from "./tabs.ts";

const [starts = 38] = process.argv.slice(2).map(Number);
const until = 6500;
const directory = mkdtempSync("/tmp/ownmcp-first-");
const { key, certificate, spki } = await certificateIn(directory);
let latency = 0;
let begun = 0;
const now = () => Date.now() - begun;
const received = new Map<string, number>();
const probes: Array<number> = [];
const pages: Array<number> = [];
const server = createSecureServer({ key: readFileSync(key), cert: readFileSync(certificate), allowHTTP1: true }, (request, response) => {
  const url = new URL(request.url ?? "/", "https://localhost");
  const id = url.searchParams.get("id");
  if (id !== null) received.set(id, now());
  else if (url.pathname === probePath) probes.push(now());
  else if (url.pathname === "/") pages.push(now());
  request.resume();
  setTimeout(() => {
    if (url.pathname === "/") return response.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>first</title><link rel=icon href=data:,>");
    if (url.pathname.startsWith("/api/")) return response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ http_version: probeSubject }));
    response.writeHead(404).end();
  }, latency);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `https://localhost:${(server.address() as AddressInfo).port}`;
const account = "session";
const recipe = recipeOf(origin, "signed in");
const enrolled: Enrolled = { account, integration: "coherence", paused: false, bindings: [{ origin, subject: probeSubject }] };
const root = path.join(directory, "data");
mkdirSync(root);
const log = path.join(directory, "net.json");
const leaseIn = (data: string) => layerChromeLease(data).pipe(
  Layer.provide(
    Layer.mergeAll(
      Layer.succeed(AccountSource)({ device: "first", current: Effect.succeed([enrolled]), changes: Stream.make([enrolled]) }),
      Layer.succeed(Recipes)({ of: () => Option.some(recipe), logoOf: () => Option.none() }),
      spawnerWith([`--ignore-certificate-errors-spki-list=${spki}`, "--test-type", `--log-net-log=${log}`], undefined, undefined, () => (begun = Date.now())),
    ),
  ),
);
const requestOf = (kind: "read" | "write", id: string): SessionRequest =>
  kind === "read"
    ? { account, operation: "probe", method: "GET", url: `/api/read?id=${id}`, subject: { reply: ["http_version"] } }
    : { account, operation: "send", method: "POST", url: `/api/write?id=${id}`, body: "{}", headers: { "content-type": "application/json" }, subject: { provider: "x", mismatch: 409 } };
const send = (executor: Executor, kind: "read" | "write", id: string) =>
  Effect.gen(function* () {
    const at = now();
    const before = probes.length;
    const result = yield* Effect.result(kind === "read" ? executor.read(requestOf(kind, id)) : Effect.provideService(executor.write(requestOf(kind, id)), Admitted, { claim: id, account }));
    return { kind, id, at, took: now() - at, failure: Result.isFailure(result) ? result.failure._tag : undefined, reached: received.has(id), probed: probes.length - before };
  });
const verifier = () => {
  const text = readFileSync(log, "utf8");
  const parsed = (() => { try { return JSON.parse(text); } catch { return JSON.parse(`${text.trimEnd().replace(/,$/, "")}]}`); } })();
  const offset = Number(parsed.constants.timeTickOffset);
  const created = parsed.constants.logEventTypes["CERT_VERIFY_PROC_CREATED"];
  const at = (event: { time: string }) => Math.round(Number(event.time) + offset - begun);
  return {
    created: [...new Set(parsed.events.filter((event: { type: number }) => event.type === created).map(at))],
    cancelled: [...new Set(parsed.events.filter((event: { params?: object }) => JSON.stringify(event.params ?? {}).includes("CERT_VERIFIER_CHANGED") || (event.params as { net_error?: number } | undefined)?.net_error === -716).map(at))],
  };
};
const changes = () => {
  try {
    const text = readFileSync(log, "utf8");
    const parsed = (() => { try { return JSON.parse(text); } catch { return JSON.parse(`${text.trimEnd().replace(/,$/, "")}]}`); } })();
    const offset = Number(parsed.constants.timeTickOffset);
    const urls = new Map<number, string>();
    const cancelled: Array<string> = [];
    for (const event of parsed.events) {
      const { url, net_error: error } = event.params ?? {};
      if (typeof url === "string" && !urls.has(event.source.id)) urls.set(event.source.id, url);
      if (typeof error === "number" && error < 0 && (urls.get(event.source.id) ?? "").startsWith(origin)) cancelled.push(`${error}@${Math.round(Number(event.time) + offset - begun)}:${(urls.get(event.source.id) ?? "").slice(origin.length)}`);
    }
    return [...new Set(cancelled)];
  } catch (error) {
    return [String(error).slice(0, 80)];
  }
};
for (let start = 0; start < starts; start += 1) {
  latency = start % 2 === 0 ? 0 : 150;
  const first = (start >> 1) % 2 === 0 ? "read" : "write";
  received.clear();
  probes.length = 0;
  pages.length = 0;
  const fresh = (start >> 2) % 2 === 1;
  const data = fresh ? path.join(directory, `data-${start}`) : root;
  mkdirSync(data, { recursive: true });
  begun = Date.now();
  rmSync(log, { force: true });
  const outcome = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const leases = Context.get(yield* Layer.build(leaseIn(data)), AccountLease);
        const acquired = yield* Effect.result(leases.leaseOf(account).acquire(origin));
        const ready = now();
        if (Result.isFailure(acquired)) return { ready, acquire: acquired.failure._tag, sent: [] };
        const sent = [yield* send(acquired.success, first, `${start}-0`)];
        for (let index = 1; now() < until && sent.at(-1)?.failure === undefined; index += 1) sent.push(yield* send(acquired.success, (index % 2 === 0) === (first === "read") ? "read" : "write", `${start}-${index}`));
        yield* Effect.sleep(200);
        return { ready, acquire: "ok", sent: sent.map((entry) => ({ ...entry, reached: received.has(entry.id) })) };
      }),
    ).pipe(Effect.provide(BunServices.layer)),
  );
  const bad = outcome.sent.filter(({ failure }) => failure !== undefined);
  console.log(`FIRST ${JSON.stringify({ system: process.platform, start, latency, first, fresh, loaded: process.env["LOADED"] === "yes", page: pages[0], probe: probes[0], ...verifier(), acquire: outcome.acquire, ready: outcome.ready, pages: pages.length, requests: outcome.sent.length, firstOutcome: outcome.sent[0], bad, net: bad.length > 0 || outcome.acquire !== "ok" || pages.length !== 1 ? changes() : [] })}`);
}
server.close();
rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
process.exit(0);
