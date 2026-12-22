import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BunServices } from "@effect/platform-bun";
import { Effect, Exit, PubSub, Schema, Scope } from "effect";
import { locate } from "../../../packages/browser/locator.ts";
import { accountLayout } from "../../../packages/browser/profile.ts";
import { type Generation, generation } from "../../../packages/browser/supervisor.ts";

const Created = Schema.Struct({ targetId: Schema.String });
const isAbout = Schema.is(Schema.Struct({ targetInfo: Schema.Struct({ targetId: Schema.String, type: Schema.String }) }));
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("<!doctype html><title>events</title>", { headers: { "content-type": "text/html" } }) });
const { executable } = await Effect.runPromise(locate);
for (const discoveredBefore of [true, false])
  for (let round = 0; round < 3; round++) {
    const root = mkdtempSync(path.join(process.platform === "win32" ? tmpdir() : "/tmp", "events-"));
    const scope = Scope.makeUnsafe();
    const chrome: Generation = await Effect.runPromise(generation({ executable, layout: accountLayout(root, "a"), admission: Effect.void, place: "userDesktop" }).pipe(Scope.provide(scope), Effect.provide(BunServices.layer)));
    const call = (method: string, params: object) => Effect.runPromise(chrome.call(method, params));
    const create = async () => Schema.decodeUnknownSync(Created)(await call("Target.createTarget", { url: server.url.href, newWindow: true })).targetId;
    if (discoveredBefore) await call("Target.setDiscoverTargets", { discover: true, filter: [{}] });
    const before = await create();
    await Bun.sleep(1_000);
    const events = await Effect.runPromise(Scope.provide(chrome.events, scope));
    await call("Target.setDiscoverTargets", { discover: true, filter: [{}] });
    const signIn = await create();
    await Bun.sleep(1_000);
    const seen: Array<string> = [];
    for (const event of await Effect.runPromise(PubSub.takeUpTo(events, 1_000)))
      if (event.method === "Target.targetCreated" && isAbout(event.params)) {
        const { targetId, type } = event.params.targetInfo;
        seen.push(targetId === before ? "page before" : targetId === signIn ? "sign-in page" : type);
      }
    console.log(JSON.stringify({ system: process.platform, discoveredBefore, round, seen }));
    await Effect.runPromise(Scope.close(scope, Exit.void));
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
await server.stop(true);
process.exit(0);
