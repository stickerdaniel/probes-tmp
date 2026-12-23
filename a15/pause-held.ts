import { expect, test } from "bun:test";
import { Effect } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import type { SignIn } from "../src/lease.ts";
import { scratch } from "./harness.ts";
import { callAction, watching, withJournal } from "./platform-engine.ts";
import { assistantAt, chromeAs, closeAll, grantedIn, joinedIn, startedOn } from "./registered-accounts.ts";

const sessionOf: SignIn = (tab) => Effect.asVoid(tab.evaluate(`fetch("/session", { method: "POST", body: JSON.stringify({ account: ${JSON.stringify(tab.subject)} }) }).then(({ status }) => status)`));

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

for (const { way, resumedAt } of [
  { way: "account pause", resumedAt: undefined },
  { way: "account pause", resumedAt: 3_000 },
  { way: "account disconnect", resumedAt: undefined },
  { way: "account disconnect", resumedAt: 3_000 },
  { way: "account disconnect", resumedAt: 4_900 },
  { way: "account disconnect", resumedAt: 5_100 },
  { way: "account disconnect", resumedAt: 5_500 },
  { way: "account disconnect", resumedAt: 7_000 },
  { way: "account disconnect", resumedAt: 9_000 },
  { way: "account disconnect", resumedAt: 11_000 },
  { way: "account disconnect", resumedAt: 14_000 },
] as const) {
  test(`${way}, Chrome held at the send, ${resumedAt === undefined ? "for good" : `for ${resumedAt} ms`}`, async () => {
    const root = scratch("held");
    const [account = ""] = await joinedIn(root, 1);
    grantedIn(root, { [account]: "readWrite" });
    const sending = Promise.withResolvers<number>();
    const carriesText = (params: object = {}) => ['"send":true', "in the pipe"].every((part) => String(Reflect.get(params, "expression")).includes(part));
    const watch = watching((_, chrome) => (method, params, ...rest) =>
      Effect.suspend(() => {
        if (method === "Runtime.evaluate" && carriesText(params)) {
          process.kill(chrome.pid, "SIGSTOP");
          sending.resolve(chrome.pid);
        }
        return chrome.call(method, params, ...rest);
      }),
    );
    const observed = await Effect.runPromise(
      Effect.gen(function* () {
        const site = yield* FixtureSite;
        return yield* Effect.promise(async () => {
          try {
            const { target } = await startedOn(root, chromeAs(root, "a", sessionOf, watch.instrument));
            const { outcome } = await assistantAt(target);
            const writing = outcome("send_message", { account, conversation: "c-1", text: "in the pipe", intentId: "i-1" });
            const pid = await sending.promise;
            const began = Date.now();
            const ms = <A>(work: Promise<A>) => work.then((answer) => ({ answer, ms: Date.now() - began }));
            const [stopping, answering] = [ms(callAction(target, way, { account })), ms(writing)];
            if (resumedAt !== undefined) {
              await Bun.sleep(resumedAt);
              if (alive(pid)) process.kill(pid, "SIGCONT");
            }
            const [stop, write] = [await stopping, await answering];
            const attempt = await outcome("ownmcp_attempt_show", { tool: "send_message", account, intentId: "i-1" });
            const deadline = Date.now() + 40_000;
            while (alive(pid) && Date.now() < deadline) await Bun.sleep(50);
            const ended = alive(pid) ? "still running" : Date.now() - began;
            await Bun.sleep(1_000);
            const sent = await Effect.runPromise(site.count("send"));
            const claims = await withJournal(root, "retained", (journal) => journal.claims).catch(() => []);
            return { way, resumedAt, stop, write, attempt, chromeEndedMs: ended, sent, claims: claims.filter(({ operation }) => operation === "sendMessage").map(({ state, outcome: end }) => [state, end]) };
          } finally {
            await closeAll();
          }
        });
      }).pipe(Effect.scoped, Effect.provide(layerWith({ ports: fixedPorts }))),
    );
    console.log(`RESULT ${JSON.stringify(observed)}`);
    const { attempt, sent, write } = observed;
    const state = typeof attempt === "object" && attempt !== null && "state" in attempt ? attempt.state : attempt;
    expect({ state, unknown: write.answer === "OutcomeUnknown", sentUnnoticed: sent.effects > 0 && state !== "committed" && state !== "maybe_committed" }).toEqual({ state: write.answer === "OutcomeUnknown" ? "maybe_committed" : "committed", unknown: write.answer === "OutcomeUnknown", sentUnnoticed: false });
  }, 180_000);
}
