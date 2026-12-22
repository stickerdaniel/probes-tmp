import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BunServices } from "@effect/platform-bun";
import { Effect, Exit, Schema, Scope } from "effect";
import { locate } from "../../../packages/browser/locator.ts";
import { accountLayout } from "../../../packages/browser/profile.ts";
import { type Generation, generation } from "../../../packages/browser/supervisor.ts";

const windows = process.platform === "win32";
const system = await (windows ? import("./screen-win32.ts") : process.platform === "darwin" ? import("./screen-darwin.ts") : import("./screen-linux.ts"));
const Created = Schema.Struct({ targetId: Schema.String });
const Attached = Schema.Struct({ sessionId: Schema.String });
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: ({ url }) => new Response(`<!doctype html><title>${new URL(url).pathname === "/popup" ? "popup" : "main"}</title>`, { headers: { "content-type": "text/html" } }),
});
const { executable } = await Effect.runPromise(locate);
for (let round = 0; round < 4; round++) {
  const root = mkdtempSync(path.join(windows ? tmpdir() : "/tmp", "popup-"));
  const scope = Scope.makeUnsafe();
  const chrome: Generation = await Effect.runPromise(generation({ executable, layout: accountLayout(root, "a"), admission: Effect.void, place: "userDesktop" }).pipe(Scope.provide(scope), Effect.provide(BunServices.layer)));
  const call = (method: string, params: object, sessionId?: string) => Effect.runPromise(chrome.call(method, params, sessionId));
  const { targetId } = Schema.decodeUnknownSync(Created)(await call("Target.createTarget", { url: server.url.href, newWindow: true }));
  const { sessionId } = Schema.decodeUnknownSync(Attached)(await call("Target.attachToTarget", { targetId, flatten: true }));
  await Bun.sleep(2_000);
  await call("Runtime.evaluate", { expression: `open("/popup", "popup", "width=420,height=420,left=120,top=120") !== null`, userGesture: true }, sessionId);
  await Bun.sleep(3_000);
  const opened = system.stack(chrome.pid);
  const uncover = system.cover();
  await Bun.sleep(2_000);
  const covered = { ...system.look(chrome.pid), order: undefined };
  await call("Target.activateTarget", { targetId });
  await Bun.sleep(1_500);
  console.log(JSON.stringify({ system: process.platform, round, opened, covered, raised: system.stack(chrome.pid), after: { ...system.look(chrome.pid), order: undefined } }));
  uncover();
  await Effect.runPromise(Scope.close(scope, Exit.void));
  rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
await server.stop(true);
process.exit(0);
