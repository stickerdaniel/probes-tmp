import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { SessionUnavailable } from "@ownmcp.dev/core/executor";
import { Effect, Layer, Logger } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import type { SignIn } from "../src/lease.ts";
import { siteRecipeWith } from "./edited-recipe.ts";
import { fixtureRecipe, watching } from "./platform-engine.ts";
import { changesOf } from "./recipe-changes.ts";
import { assistantAt, chromeAs, closeAll, grantedIn, joinedIn, startedOn } from "./registered-accounts.ts";

const { operations } = fixtureRecipe.document;
const text = { type: "string" };
const edits = {
  "auth.signedOut": [{ location: "/login" }],
  "operations.getConversation": { ...operations["getConversation"], rows: undefined, projection: { id: "#/conversation/id", title: "#/conversation/title" }, output: { schema: { type: "object", properties: { id: text, title: text }, required: ["id", "title"] }, entity: "conversation" } },
  "operations.sendMessage.projection": { message: "#/messageId" },
  "operations.sendMessage.output": { schema: { type: "object", properties: { message: text }, required: ["message"] } },
};

const sessionOf: SignIn = (tab) =>
  Effect.flatMap(tab.evaluate(`fetch("/session", { method: "POST", body: JSON.stringify({ account: ${JSON.stringify(tab.subject)} }) }).then((response) => response.status)`), (status) => (status === 200 ? Effect.void : Effect.fail(new SessionUnavailable({ account: tab.subject }))));

const round = (heldFor: number) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const site = yield* FixtureSite;
        const on = <A>(work: Effect.Effect<A>) => Effect.runPromise(work);
        return yield* Effect.promise(async () => {
          const root = mkdtempSync(path.join(tmpdir(), "ownmcp-window-"));
          const [account = ""] = await joinedIn(root, 1);
          grantedIn(root, { [account]: "readWrite" });
          const changes = changesOf();
          const watch = watching();
          const { target } = await startedOn(root, chromeAs(root, "a", sessionOf, watch.instrument), changes.follow);
          const { outcome } = await assistantAt(target);
          const watcher = await assistantAt(target);
          const fresh = async () => JSON.stringify((await watcher.tools()).find(({ name }) => name === "send_message")?.["outputSchema"] ?? null).includes('"message"');
          const counts = async () => ({ reads: (await on(site.count("conversation"))).requests, sends: await on(site.count("send")) });
          const first = await outcome("get_conversation", { account, id: "c-4" });
          const hold = heldFor > 0 ? await on(site.hold("send", "after")) : undefined;
          const holding = hold === undefined ? undefined : outcome("send_message", { account, conversation: "c-1", text: "holds the old Chrome", intentId: "i-hold" });
          if (hold !== undefined) await on(hold.reached);
          const before = await counts();
          const next = siteRecipeWith(edits);
          const at = performance.now();
          const since = () => Math.round(performance.now() - at);
          const replaced = changes.replace(next).then(since);
          let listed: number | undefined;
          const listing = (async () => {
            while (listed === undefined && since() < 90_000) {
              if (await fresh()) listed = since();
              else await Bun.sleep(10);
            }
          })();
          await Bun.sleep(heldFor > 0 ? 300 : 0);
          const asked = async (tool: string, input: { readonly [key: string]: string }) => {
            const from = since();
            const answer = await outcome(tool, { account, ...input });
            return { from, to: since(), answer };
          };
          const inside = Promise.all([asked("get_conversation", { id: "c-4" }), asked("get_conversation", { id: "c-2" }), asked("send_message", { conversation: "c-3", text: "in the window", intentId: "i-window" })]);
          if (hold !== undefined) {
            await Bun.sleep(heldFor);
            await on(hold.release);
          }
          const [stored, read, write] = await inside;
          const [exchangeOver] = [await replaced, await listing];
          const after = await counts();
          const attempt = await outcome("ownmcp_attempt_show", { tool: "send_message", account, intentId: "i-window" });
          const repeat = await outcome("send_message", { account, conversation: "c-3", text: "in the window", intentId: "i-window" });
          const later = await asked("get_conversation", { id: "c-5" });
          const written = (await on(site.messages("a", "c-3"))).filter((message) => message.text === "in the window").length;
          const held = holding === undefined ? undefined : await holding;
          await closeAll();
          return { heldFor, exchangeOver, listedAfter: listed, stored, read, write, attempt, repeat, later, requests: { reads: after.reads - before.reads, sends: after.sends.requests - before.sends.requests, effects: after.sends.effects - before.sends.effects }, writtenInC3: written, held, first: JSON.stringify(first).length, chromes: watch.watched().length };
        });
      }),
    ).pipe(Effect.provide(Layer.merge(layerWith({ ports: fixedPorts }), Logger.layer([])))),
  );

for (const heldFor of [0, 6_000])
  test(`a call while the old Chrome closes, held for ${heldFor} ms`, async () => {
    const seen = await round(heldFor);
    console.log("RESULT", JSON.stringify(seen));
    expect(seen.chromes).toBeGreaterThan(0);
  }, 240_000);
