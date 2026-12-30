import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { flush, latest, pass, ready, site, type World, withWorld } from "./stand-in.ts";

const other = "https://other.test";
const documentOf = (outcome: any) => outcome?.document as string | undefined;

const served = (use: (made: World, desktop: ReturnType<typeof latest>) => Effect.Effect<void, unknown, any>) =>
  withWorld(
    (made) => Effect.flatMap(ready(made), (desktop) => use(made, desktop) as Effect.Effect<void>),
    (made) => { made.patterns.add(`${site}/*`); made.patterns.add(`${other}/*`); },
  );

describe("review d", () => {
  test("U1 a memory that answers after 3 s: the old own tab is closed by a later start", () =>
    served((made, desktop) =>
      Effect.gen(function* () {
        desktop.request(1);
        yield* flush;
        const [old] = made.created;
        let wait: (() => void) | undefined;
        made.world.onRecall = () => new Promise<void>((resolve) => { wait = resolve; });
        yield* made.restartWorker();
        yield* pass("2 seconds");
        yield* pass("1 second");
        wait?.();
        made.world.onRecall = () => undefined;
        yield* flush;
        const next = yield* ready(made);
        console.log("U1 marks before the next own tab", made.kept(), "old tab", old, "pages", [...made.pages.keys()]);
        next.request(2, { origin: other });
        yield* flush;
        console.log("U1 marks after it", made.kept());
        yield* made.restartWorker();
        yield* pass("10 minutes");
        console.log("U1 pages at the end", [...made.pages.keys()], "marks", made.kept());
        expect(made.pages.has(old ?? 0)).toBe(false);
      }),
    ));

  test("U2 a request that names its document runs while Chrome refuses to close the tab", () =>
    served((made, desktop) =>
      Effect.gen(function* () {
        desktop.request(1);
        yield* flush;
        const document = documentOf(desktop.outcome(1));
        made.world.onRemove = () => { throw new Error("Tabs cannot be edited right now (user may be dragging a tab)."); };
        yield* pass("5 minutes");
        made.world.answer = () => undefined;
        desktop.request(2, { method: "POST", document: document ?? "" });
        yield* flush;
        console.log("U2 sent", made.sentToSite(), "outcome before the closing", desktop.outcome(2));
        made.world.onRemove = () => undefined;
        yield* pass("1 second");
        console.log("U2 outcome after the closing", desktop.outcome(2), "pages", [...made.pages.keys()]);
        expect(desktop.outcome(2)).toBeUndefined();
      }),
    ));
});
