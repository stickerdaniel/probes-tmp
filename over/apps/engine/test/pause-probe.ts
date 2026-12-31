import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { firstConnection, type Step } from "@ownmcp.dev/core/account";
import { Context, Deferred, Effect, Fiber, Layer, Logger, Schema, SubscriptionRef } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { turnsOver } from "../src/account-turns.ts";
import { AccountLease } from "../src/dispatch.ts";
import { chromeEnrolment, enrolled, evaluatedIn, sourceWith, watching } from "./platform-engine.ts";

const seconds = 45;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const moved: Step = { _tag: "Moved", account: { ...firstConnection, _tag: "Paused" } };

const round = (leaves: boolean) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const site = yield* FixtureSite;
        const { instrument, watched } = watching();
        const source = sourceWith([enrolled("a")]);
        const lease = Context.get(yield* Layer.build(chromeEnrolment(mkdtempSync(path.join(tmpdir(), "ownmcp-pause-")), source, instrument).enrolment), AccountLease);
        const executor = lease.leaseOf("a").acquire(site.origin);
        const read = yield* Effect.scoped(Effect.flatMap(executor, (held) => held.read({ account: "a", operation: "held", method: "GET", url: "/api/held", subject: { reply: ["account", "id"] } })));
        const [page] = watched();
        if (page === undefined) throw new Error("No Chrome started.");
        yield* Effect.promise(() => evaluatedIn(page, `(setInterval(() => void fetch("/api/held").catch(() => undefined), 1000), 1)`, Schema.Number));
        const writing = yield* Deferred.make<void>();
        const apply = () => Effect.andThen(Deferred.succeed(writing, undefined), Effect.andThen(Effect.sleep("100 millis"), Effect.as(SubscriptionRef.update(source, (rows) => rows.map((row) => ({ ...row, paused: true }))), moved)));
        const turns = turnsOver({ apply }, { rest: lease.rest, retire: lease.retire, fork: Effect.forkDetach });
        const pausing = yield* Effect.forkChild(turns.pause("a"));
        yield* Deferred.await(writing);
        yield* leaves ? Fiber.interrupt(pausing) : Fiber.await(pausing);
        yield* Effect.sleep("5 seconds");
        const from = { alive: alive(page.pid), requests: yield* site.requestsOf("a") };
        yield* Effect.sleep(`${seconds} seconds`);
        const to = { alive: alive(page.pid), requests: yield* site.requestsOf("a") };
        yield* turns.pause("a");
        yield* Effect.sleep("5 seconds");
        return { read: read.status, chromes: watched().length, aliveAfter5s: from.alive, aliveAtTheEnd: to.alive, requestsOfThePage: to.requests - from.requests, seconds, aliveAfterASecondPause: alive(page.pid) };
      }),
    ).pipe(Effect.provide(Layer.merge(layerWith({ ports: fixedPorts }), Logger.layer([])))),
  );

for (const [name, leaves] of [["the caller stays", false], ["the caller leaves during the write", true]] as const)
  test(name, async () => {
    const seen = await round(leaves);
    console.log("RESULT", name, JSON.stringify(seen));
    expect(seen.read).toBe(200);
  }, 300_000);
