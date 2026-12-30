import { describe, expect, test } from "bun:test";
import { copyFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { Effect, Exit, Fiber, Deferred } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { makeMirror as makeBase, mirrorMigrations as baseMigrations } from "./zz-review-base.ts";
import { type Mirror, mirrorMigrations, type Observation, makeMirror } from "./mirror.ts";
import { open, readOpened } from "./store.ts";
import { cache, logOf, mirrorAt, observation, runMirror } from "./test/mirror-support.ts";
import { handlesAt, makeLog, openFence, runLifetime, seeded, vaultOf, observation as lifeObservation } from "./test/lifetime-support.ts";
import { keyOf, scratch } from "./test/support.ts";

const store = (file: string) => ({ path: file, key: keyOf(5), identity: "account", generation: "retained", migrations: mirrorMigrations }) as const;
const say = (name: string, value: unknown) => console.log(`PROBE ${name} ${JSON.stringify(value)}`);
const all = (sql: SqlClient.SqlClient) => sql<Record<string, unknown>>`SELECT e.id, e.class, e.revision, e.removed_at AS removed, e.body, e.text, e.digest, e.seq, (SELECT text FROM search_text_a t WHERE t.entry = e.entry) AS posting FROM entity e ORDER BY e.id`;

const oldStore = (file: string) =>
  Effect.scoped(
    Effect.gen(function* () {
      const sql = yield* open({ ...store(file), generation: "fresh", migrations: baseMigrations });
      const mirror = yield* makeBase().pipe(Effect.provideService(SqlClient.SqlClient, sql));
      const put = (id: string, over: Partial<Observation> = {}) => mirror.put(observation(id, `body ${id}`, { readAt: 10, revision: 10, text: `text ${id}`, digest: "d", ...over }));
      yield* put("log-live");
      yield* put("cache-live", { retention: cache(1_000_000) });
      yield* put("log-gone");
      yield* mirror.remove("message", "log-gone", "granted", 50);
      yield* put("cache-gone", { retention: cache(1_000_000) });
      yield* mirror.remove("message", "cache-gone", "granted", 50);
      return yield* sql<Record<string, unknown>>`SELECT id, class, removed_at, text, digest FROM entity ORDER BY id`;
    }),
  );

describe("old rows", () => {
  const over = (use: (mirror: Mirror) => Effect.Effect<unknown, unknown>) =>
    scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const file = path.join(directory, "a.db");
          const before = yield* oldStore(file);
          const { mirror, sql } = yield* mirrorAt(file, "retained", mirrorMigrations, { epoch: 1 });
          const migrated = yield* all(sql);
          const written = yield* use(mirror);
          return { before, migrated, written, rows: yield* all(sql), log: yield* logOf(sql) };
        }),
      ),
    );
  test("a: state after the migration", async () => {
    const seen = await over(() => Effect.void);
    say("old.before", seen.before);
    say("old.migrated", seen.migrated);
  });
  test("b: older page over each old marker", async () => {
    const seen = await over((mirror) => Effect.all([mirror.put(observation("log-gone", "older", { readAt: 40, revision: 40 })), mirror.put(observation("cache-gone", "older", { readAt: 40, revision: 40 }))]));
    say("old.page-before-removal", [seen.written, seen.rows, seen.log]);
  });
  test("c: later cached answer over each old marker", async () => {
    const seen = await over((mirror) => Effect.forEach(["log-gone", "cache-gone"], (id) => mirror.put(observation(id, "answer", { readAt: 60, revision: 60, retention: cache(1_000_000) }))));
    say("old.cache-after-removal", [seen.written, seen.rows, seen.log]);
  });
  test("d: later removal of each old row, and live rows", async () => {
    const seen = await over((mirror) => Effect.forEach(["log-gone", "cache-gone", "log-live", "cache-live"], (id) => mirror.remove("message", id, "granted", 60)));
    say("old.remove", [seen.written, seen.rows, seen.log]);
  });
  test("e: same page again over old live rows", async () => {
    const seen = await over((mirror) => Effect.forEach(["log-live", "cache-live"], (id) => mirror.put(observation(id, `body ${id}`, { readAt: 70, revision: 70, text: `text ${id}`, digest: "d" }))));
    say("old.same-page", [seen.written, seen.rows, seen.log]);
  });
});

type Model = { readonly class: "log" | "cache"; readonly revision: number; readonly removed: boolean; readonly body: string; readonly text: string | null; readonly digest: string | null; readonly seq: number; readonly until: number };

describe("random orders", () => {
  test("a model of the rules agrees with the store", async () => {
    let seed = 20261230;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return (seed >> 8) % n;
    };
    let steps = 0;
    const kinds: Record<string, number> = {};
    await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const file = path.join(directory, "a.db");
          const { mirror, sql } = yield* mirrorAt(file, "fresh", mirrorMigrations, { epoch: 1 });
          const reader = yield* readOpened(store(file));
          let clock = 1_000;
          yield* TestClock.setTime(clock);
          let model = new Map<string, Model>();
          let sequence = 0;
          const purge = () => {
            for (const [id, row] of model) if (row.class === "cache" && row.until <= clock) model.delete(id);
          };
          const shown = () => [...model].filter(([, row]) => row.class === "log").map(([id, row]) => [id, row.removed ? null : [row.body, row.digest]] as const).toSorted(([l], [r]) => (l < r ? -1 : 1));
          for (let round = 0; round < 2500; round += 1) {
            const id = `m${random(3)}`;
            const op = random(10);
            const keep = new Map(model);
            const keptSequence = sequence;
            const rollback = random(5) === 0;
            const before = JSON.stringify(shown());
            const at = clock - random(40);
            const body = `b${random(3)}`;
            const digest = [undefined, "x", "y"][random(3)];
            const text = [undefined, "", `t-${body}`][random(3)];
            purge();
            const known = model.get(id);
            let expected: string = "void";
            let work: Effect.Effect<unknown, unknown>;
            if (op < 5) {
              const isLog = op < 3;
              const maxAge = [0, 5, 30, 500][random(4)] ?? 5;
              work = mirror.put(observation(id, body, { readAt: at, revision: at, retention: isLog ? { class: "log" } : cache(maxAge), ...(digest === undefined ? {} : { digest }), ...(text === undefined ? {} : { text }) }));
              const held = isLog && known?.class === "cache" ? undefined : known;
              const next = { class: isLog ? "log" : "cache", revision: at, removed: false, body, text: text ?? null, digest: digest ?? null, until: isLog ? Infinity : at + maxAge } as const;
              if (held !== undefined && (at < held.revision || (held.removed && at <= held.revision))) expected = "stale";
              else if (!isLog && held?.class === "log") expected = "discarded";
              else if (!isLog && at + maxAge <= clock) {
                expected = "discarded";
                model.delete(id);
              } else if (held !== undefined && at === held.revision && held.body !== body) expected = "conflict";
              else {
                const content = isLog && (held === undefined || held.removed || held.body !== body || held.digest !== next.digest);
                const seq = content ? ++sequence : (held?.seq ?? 0);
                expected = held !== undefined && at === held.revision ? "unchanged" : "stored";
                model.set(id, expected === "unchanged" && held !== undefined ? { ...held, digest: next.digest, seq, until: isLog ? Infinity : held.until } : { ...next, seq });
              }
            } else if (op < 7) {
              work = mirror.remove("message", id, "granted", at);
              if (known !== undefined && (at < known.revision || (known.removed && at <= known.revision))) expected = "stale";
              else {
                expected = "stored";
                const seq = known === undefined || !known.removed ? ++sequence : known.seq;
                model.set(id, { class: "log", revision: at, removed: true, body: "", text: null, digest: null, seq, until: Infinity });
              }
            } else if (op < 8) {
              work = mirror.invalidate("message", id);
              if (known?.class === "cache") model.delete(id);
            } else {
              clock += random(20);
              yield* TestClock.setTime(clock);
              continue;
            }
            const changes = sequence - keptSequence;
            if (changes > 1) throw new Error("model");
            if ((JSON.stringify(shown()) !== before) !== (changes === 1)) throw new Error(`the model shows a change without a number at ${round}: ${before} ${JSON.stringify(shown())}`);
            const written = rollback ? (yield* Effect.exit(sql.withTransaction(Effect.andThen(work, Effect.fail("back")))), "back") : yield* work;
            if (rollback) {
              model = keep;
              sequence = keptSequence;
            } else if (expected !== "void") {
              kinds[String(written)] = (kinds[String(written)] ?? 0) + 1;
              expect([round, written]).toEqual([round, expected]);
            }
            const rows = yield* all(reader);
            const now = (rollback ? [...keep] : [...model]).toSorted(([l], [r]) => (l < r ? -1 : 1));
            expect([round, rows.map((row) => [row["id"], row["class"], row["revision"], row["removed"] !== null, row["body"], row["text"], row["digest"], row["seq"], row["posting"]])]).toEqual([round, now.map(([key, row]) => [key, row.class, row.revision, row.removed, row.body, row.text, row.digest, row.seq, row.removed ? null : (row.text ?? row.body)])]);
            expect((yield* logOf(reader))?.sequence).toBe(sequence);
            steps += 1;
          }
          say("random", { steps, kinds, sequence });
        }),
      ),
    );
  }, 300_000);

  test("two operations at one millisecond", async () => {
    const seen = await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const { mirror, sql } = yield* mirrorAt(path.join(directory, "a.db"), "fresh");
          const written = [yield* mirror.put(observation("m", "same", { readAt: 30, revision: 30, digest: "one", text: "alpha words" })), yield* mirror.put(observation("m", "same", { readAt: 30, revision: 30, digest: "two", text: "beta words" }))];
          return { written, rows: yield* all(sql) };
        }),
      ),
    );
    say("same-ms", seen);
  });
});

describe("the reader", () => {
  test("a reader inside of a writing transaction, an interrupted reader, and WAL growth", async () => {
    await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const file = path.join(directory, "a.db");
          const { mirror, sql } = yield* mirrorAt(file, "fresh", mirrorMigrations, { epoch: 1 });
          const reader = yield* readOpened(store(file));
          yield* mirror.put(observation("m0", "zero"));
          const inside = yield* sql.withTransaction(Effect.andThen(mirror.put(observation("m1", "one")), logOf(reader)));
          const wal = () => statSync(`${file}-wal`).size;
          const batch = (from: number) => Effect.forEach(Array.from({ length: 1500 }, (_, at) => at), (at) => mirror.put(observation(`w${from}-${at}`, `${"x".repeat(800)} ${from} ${at}`)), { discard: true });
          yield* batch(1);
          const alone = wal();
          const ready = yield* Deferred.make<void>();
          const held = yield* Effect.forkChild(reader.withTransaction(Effect.andThen(logOf(reader), Effect.andThen(Deferred.succeed(ready, undefined), Effect.never))));
          yield* Deferred.await(ready);
          yield* batch(2);
          const during = wal();
          yield* batch(3);
          const longer = wal();
          yield* Fiber.interrupt(held);
          const after = yield* reader.withTransaction(logOf(reader));
          yield* batch(4);
          const end = wal();
          const changes = "SELECT kind, id, seq FROM entity WHERE seq > ? AND seq <= ? ORDER BY seq LIMIT 100";
          const plans = {
            bound: yield* reader.unsafe(`EXPLAIN QUERY PLAN ${changes}`, [5, 500]),
            literal: yield* reader.unsafe(`EXPLAIN QUERY PLAN ${changes.replace("WHERE", "WHERE seq > 0 AND")}`, [5, 500]),
            entities: yield* reader.unsafe("EXPLAIN QUERY PLAN SELECT id, kind, seq FROM entity WHERE class = 'log' AND (id, kind) > (?, ?) ORDER BY id, kind LIMIT 100", ["a", "b"]),
          };
          say("reader", { inside, alone, during, longer, after, end, plans: Object.fromEntries(Object.entries(plans).map(([name, rows]) => [name, rows.map((row) => (row as { detail: string }).detail)])) });
        }),
      ),
    );
  }, 300_000);

  test("the shape of the tables of the log", async () => {
    await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const { sql } = yield* mirrorAt(path.join(directory, "a.db"), "fresh");
          const gap = (seq: number, start: string | null, end: string | null, at: number) => Effect.map(Effect.exit(sql`INSERT INTO change_gap (seq, source, epoch, start, end, noticed_at, kinds) VALUES (${seq}, 's', 'e', ${start}, ${end}, ${at}, '["message"]')`), Exit.isSuccess);
          say("gaps", {
            known: yield* gap(1, "20", "23", 1),
            repeated: yield* gap(2, "20", "23", 9),
            longer: yield* gap(3, "20", "35", 1),
            open1: yield* gap(4, "20", null, 1),
            open1again: yield* gap(5, "20", null, 1),
            open2: yield* gap(6, "20", null, 2),
            both1: yield* gap(7, null, null, 1),
            both2: yield* gap(8, null, null, 2),
            textnull: yield* gap(9, "null", "23", 1),
            nullstart: yield* gap(10, null, "23", 1),
          });
        }),
      ),
    );
  });
});

describe("costs", () => {
  test("an old store with 200,000 rows", async () => {
    await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const file = path.join(directory, "a.db");
          yield* Effect.scoped(
            Effect.gen(function* () {
              const sql = yield* open({ ...store(file), generation: "fresh", migrations: baseMigrations });
              yield* sql`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200000) INSERT INTO entity (kind, id, scope, class, read_at, attribution, body, body_bytes, revision) SELECT 'message', 'm' || i, 'granted', 'log', 1, '{"author":null}', hex(randomblob(150)), 300, 1 FROM n`;
            }),
          );
          const size = statSync(file).size;
          const start = performance.now();
          yield* Effect.scoped(open(store(file)));
          const migrated = performance.now() - start;
          const again = performance.now();
          yield* Effect.scoped(open(store(file)));
          say("migration", { size, migrated, reopened: performance.now() - again, after: statSync(file).size });
        }),
      ),
    );
  }, 300_000);

  test("sixty accounts with one and with two connections", async () => {
    const fds = () => readdirSync("/proc/self/fd").length;
    const accounts = 60;
    await scratch(async (directory) => {
      for (let at = 0; at < accounts; at += 1)
        await runMirror(
          Effect.gen(function* () {
            const { mirror } = yield* mirrorAt(path.join(directory, `${at}.db`), "fresh");
            for (let row = 0; row < 40; row += 1) yield* mirror.put(observation(`m${row}`, "word ".repeat(100)));
          }),
        );
      for (const double of [false, true, false, true]) {
        await runMirror(
          Effect.gen(function* () {
            Bun.gc(true);
            const before = { fds: fds(), rss: process.memoryUsage().rss, at: performance.now() };
            for (let at = 0; at < accounts; at += 1) {
              const file = path.join(directory, `${at}.db`);
              const sql = yield* open(store(file));
              const read = double ? yield* readOpened(store(file)) : undefined;
              yield* makeMirror({ epoch: 1 }).pipe(Effect.provideService(SqlClient.SqlClient, sql));
              if (read !== undefined) yield* read`SELECT id, body, seq FROM entity ORDER BY id`;
            }
            const opened = performance.now() - before.at;
            say("accounts", { double, ms: Math.round(opened), fds: fds() - before.fds, rssMiB: Math.round((process.memoryUsage().rss - before.rss) / 1048576) });
          }),
        );
      }
    });
  }, 300_000);
});

describe("generations", () => {
  test("a copy from before the migration comes back with the epoch unchanged", async () => {
    await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const file = path.join(directory, "a.db");
          yield* oldStore(file);
          copyFileSync(file, `${file}.old`);
          const run = (body: string, count: number) =>
            Effect.scoped(
              Effect.gen(function* () {
                const { mirror, sql } = yield* mirrorAt(file, "retained", mirrorMigrations, { epoch: 1 });
                for (let at = 1; at <= count; at += 1) yield* mirror.put(observation("log-live", `${body} ${at}`, { readAt: 100 + at, revision: 100 + at }));
                return yield* logOf(sql);
              }),
            );
          const first = yield* run("first", 5);
          copyFileSync(`${file}.old`, file);
          say("copy-before-migration", { first, back: yield* run("other", 0), grown: yield* run("other", 6) });
        }),
      ),
    );
  });

  test("a failed write of the generation, then the next opening", async () => {
    await scratch((directory) =>
      runMirror(
        Effect.gen(function* () {
          const file = path.join(directory, "a.db");
          yield* oldStore(file);
          const failed = yield* Effect.scoped(
            Effect.gen(function* () {
              const sql = yield* open(store(file));
              yield* sql`CREATE TEMP TRIGGER refuse BEFORE UPDATE OF generation ON main.change_log BEGIN SELECT RAISE(ABORT, 'refused'); END`;
              return Exit.isFailure(yield* Effect.exit(makeMirror({ epoch: 1 }).pipe(Effect.provideService(SqlClient.SqlClient, sql))));
            }),
          );
          const next = yield* Effect.scoped(Effect.flatMap(mirrorAt(file, "retained", mirrorMigrations, { epoch: 2 }), ({ sql }) => logOf(sql)));
          say("failed-generation", { failed, next });
        }),
      ),
    );
  });

  test("the reader of a lifetime refuses a write, an interrupted one leaves it usable, and it closes before the writer", async () => {
    await scratch(async (root) => {
      const refs = [["a", "g1"]] as const;
      const log = makeLog();
      await runLifetime(
        log,
        vaultOf(refs),
        Effect.gen(function* () {
          yield* seeded(root, refs);
          const fence = yield* openFence(root, "fresh");
          const handles = yield* handlesAt(root, fence, refs, log);
          const refused = yield* handles.borrow("a", ({ read }) => Effect.map(Effect.exit(read`UPDATE entity SET body = 'x'`), Exit.isFailure));
          const ready = yield* Deferred.make<void>();
          const held = yield* Effect.forkChild(handles.borrow("a", ({ read }) => read.withTransaction(Effect.andThen(logOf(read), Effect.andThen(Deferred.succeed(ready, undefined), Effect.never)))));
          yield* Deferred.await(ready);
          yield* handles.borrow("a", ({ mirror }) => mirror.put(lifeObservation("late", "late body")));
          yield* Fiber.interrupt(held);
          const after = yield* handles.borrow("a", ({ read }) => read.withTransaction(logOf(read)));
          yield* handles.retire("a", "Disconnected");
          const left = readdirSync(path.join(root, "a", "g1"));
          say("lifetime", { refused, after, left, events: log.events.filter(({ kind, account }) => account === "a" && (kind === "open" || kind === "close")).map(({ kind, detail }) => `${kind} ${detail.split(" ")[0]}`) });
        }),
      );
    });
  });
});
