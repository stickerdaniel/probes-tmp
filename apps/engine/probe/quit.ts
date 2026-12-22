import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { Duration, Effect, Exit, Option, Schema, Scope } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { chromeEnrolment, enrolled, errorClassOf, grantOver, mcpAt, platformAt, runDaemon, seedAccounts, sourceWith, testEndpoint, watching } from "../test/platform-engine.ts";

const Attached = Schema.Struct({ sessionId: Schema.String });
const ways = {
  terminate: (pid: number) => `ObjC.import("AppKit"); $.NSRunningApplication.runningApplicationWithProcessIdentifier(${pid}).terminate`,
  "Cmd+Q": (pid: number) => `ObjC.import("AppKit"); ObjC.import("CoreGraphics");
    $.NSRunningApplication.runningApplicationWithProcessIdentifier(${pid}).activateWithOptions(2);
    delay(1);
    for (const down of [true, false]) { const event = $.CGEventCreateKeyboardEvent(null, 12, down); $.CGEventSetFlags(event, $.kCGEventFlagMaskCommand); $.CGEventPost($.kCGHIDEventTap, event); delay(0.1); }`,
} as const;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

for (const [way, script] of Object.entries(ways))
  for (let round = 0; round < 3; round++) {
    const root = mkdtempSync("/tmp/quit-");
    await seedAccounts(root, ["a"]);
    const watch = watching();
    await Effect.runPromise(
      Effect.gen(function* () {
        const site = yield* FixtureSite;
        yield* Effect.promise(async () => {
          const target = testEndpoint(root);
          const enrolment = chromeEnrolment(root, sourceWith([enrolled("a")]), watch.instrument, undefined, () => Effect.void);
          const daemon = runDaemon(platformAt(root).place, target, undefined, enrolment.enrolment);
          await daemon.announced;
          await grantOver(target, { principal: { entry: "stdio", profile: "default" }, selection: { kind: "allAccounts", defaultLevel: "readWrite" }, newTools: "level", known: [], entries: [] });
          const client = await mcpAt(target, "default");
          const read = async () => {
            const reply = await client.called("whoami", { account: "a" });
            return errorClassOf(reply) ?? "answered";
          };
          const scope = Scope.makeUnsafe();
          const lease = await enrolment.lease;
          const opened = await Effect.runPromise(Scope.provide(lease.window("a", site.origin), scope));
          const generation = watch.watched().at(-1);
          const page = generation?.made.at(-1);
          if (generation === undefined || page === undefined) throw new Error("no window");
          await Bun.sleep(2_000);
          const { sessionId } = Schema.decodeUnknownSync(Attached)(await Effect.runPromise(generation.chrome.call("Target.attachToTarget", { targetId: page, flatten: true })));
          await Effect.runPromise(generation.chrome.call("Runtime.evaluate", { expression: `fetch("/session", { method: "POST", body: JSON.stringify({ account: "a" }) }).then(({ status }) => status)`, awaitPromise: true }, sessionId));
          const during = await read();
          const asked = Bun.spawnSync(["osascript", "-l", "JavaScript", "-e", script(generation.pid)], { stdout: "pipe", stderr: "pipe" });
          const ended = Option.getOrElse(await Effect.runPromise(Effect.timeoutOption(opened.ended, Duration.seconds(30))), () => "still open");
          await Bun.sleep(1_000);
          const gone = !alive(generation.pid);
          const answers = [await read(), await read()];
          await Effect.runPromise(Scope.close(scope, Exit.void));
          answers.push(await read());
          console.log(JSON.stringify({ way, round, during, asked: asked.stderr.toString().trim(), ended, gone, answers, chromes: watch.watched().length }));
          client.close();
          await daemon.stop();
        });
      }).pipe(Effect.provide(layerWith({ ports: fixedPorts })), Effect.scoped),
    ).catch((error: unknown) => console.log(JSON.stringify({ way, round, failed: String(error) })));
    rmSync(path.resolve(root), { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
process.exit(0);
