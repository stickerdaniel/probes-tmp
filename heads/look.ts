import { dlopen } from "bun:ffi";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";
import { SqlClient } from "effect/sql";
import { journalMigrations } from "../packages/core/journal.ts";
import { Carrier } from "../packages/mirror/carrier.ts";
import { create, open, StoreRefused, type StoreOptions } from "../packages/mirror/store.ts";
import { carrier, keyOf } from "../packages/mirror/test/support.ts";

const f = dlopen(path.join(import.meta.dir, "fault.so"), { f_arm: { args: ["i32", "i64", "i64", "cstring"], returns: "void" }, f_disarm: { args: [], returns: "i64" }, f_carrier: { args: ["cstring"], returns: "void" } }).symbols;
f.f_carrier(Buffer.from("sqlcipher.node\0"));
const arm = (kind: number, at: number, count: number, match: string) => f.f_arm(kind, at, count, Buffer.from(`${match}\0`));
const step = Number(process.env["STEP"] ?? 3);
const states = (process.env["STATES"] ?? "torn,logged,closed").split(",") as ReadonlyArray<"torn" | "logged" | "closed">;
const directory = fs.mkdtempSync(path.join(tmpdir(), "look-"));
const file = path.join(directory, "dispatch.sqlite");
const options: StoreOptions = { path: file, key: keyOf(1), identity: "dispatch", generation: "retained", migrations: journalMigrations, onDamage: () => undefined };
const run = <A, E>(use: Effect.Effect<A, E, SqlClient.SqlClient>) => Effect.runPromise(Effect.flatMap(open(options), (client) => Effect.provideService(use, SqlClient.SqlClient, client)).pipe(Effect.scoped, Effect.provideService(Carrier, carrier), Effect.provide(Reactivity.layer)));
const rows = Effect.gen(function* () { const sql = yield* SqlClient.SqlClient; const [row] = yield* sql<{ n: number }>`SELECT count(*) AS n FROM history`; yield* sql`SELECT sum(length(origin)) FROM cooldown`; return row?.n; });
const fill = (from: number, to: number) => Effect.gen(function* () { const sql = yield* SqlClient.SqlClient; yield* sql.withTransaction(Effect.gen(function* () { for (let i = from; i < to; i++) { yield* sql`INSERT INTO history (account, operation, requests, at, result) VALUES (${`a${i % 3}`}, 'send_message', 1, ${i}, 'succeeded')`; yield* sql`INSERT INTO cooldown (account, origin, until) VALUES (${`acc-${i}`}, ${"o".repeat(i % 50 === 0 ? 9000 : 60)}, ${i})`; } })); });
const told = async () => { try { return `${await run(rows)} rows`; } catch (error) { return error instanceof StoreRefused ? `REFUSED ${error.reason}` : "unread"; } };
type State = { readonly store: Uint8Array; readonly log?: Uint8Array };
const put = ({ store, log }: State) => { for (const side of ["", "-wal", "-shm", ".suspect"]) fs.rmSync(file + side, { force: true }); fs.writeFileSync(file, store); if (log !== undefined) fs.writeFileSync(`${file}-wal`, log); fs.writeFileSync(`${file}.suspect`, ""); };
const seeded = async (count: number) => {
  for (const side of ["", "-wal", "-shm", ".suspect"]) fs.rmSync(file + side, { force: true });
  await Effect.runPromise(create({ path: file, key: keyOf(1), identity: "dispatch", migrations: journalMigrations }).pipe(Effect.provideService(Carrier, carrier), Effect.provide(Reactivity.layer)));
  await run(fill(0, count));
  const closed = fs.readFileSync(file);
  const logged = await run(Effect.andThen(fill(count, count + 40), Effect.sync(() => ({ store: fs.readFileSync(file), log: fs.readFileSync(`${file}-wal`) }))));
  const frames = new Map(Array.from({ length: Math.floor((logged.log.length - 32) / 4120) }, (_, i) => [logged.log.readUInt32BE(32 + i * 4120), logged.log.subarray(56 + i * 4120, 32 + (i + 1) * 4120)] as const));
  const torn = Buffer.from(logged.store);
  const [page = 0, data] = [...frames].find(([number]) => number > 1 && number * 4096 <= torn.length) ?? [];
  data?.copy(torn, (page - 1) * 4096, 0, 2048);
  return { closed: { store: closed }, logged, torn: { store: torn, log: logged.log } } as const;
};
let wrong = 0;
const small = await seeded(120);
for (const name of states) for (const [kind, label, match] of [[1, "EIO", "dispatch.sqlite"], [1, "EIO", "dispatch.sqlite-wal"], [3, "ENOSPC", "dispatch.sqlite"], [2, "malloc", ""]] as const) {
  put(small[name]); arm(kind, 0, 0, match); await told(); const calls = Number(f.f_disarm()) + 8;
  for (const count of [1, 2, 3, 6, 1e9]) {
    const seen: Record<string, number> = {}; let later = 0;
    for (let at = 1; at <= calls; at += kind === 2 ? step : 1) { put(small[name]); arm(kind, at, count, match); const answer = await told(); f.f_disarm(); seen[answer] = (seen[answer] ?? 0) + 1; if (/Damaged|KeyRejected/u.test(answer)) wrong += 1; if ((await told()) !== (name === "closed" ? "120 rows" : "160 rows") || fs.existsSync(`${file}.suspect`)) later += 1; }
    wrong += later; console.log("healthy", name, label, match, `x${count}`, JSON.stringify(seen), "next open wrong", later, "places", calls);
  }
}
const big = await seeded(1500);
for (const inside of [0, -1000]) { const seen: Record<string, number> = {}; for (let page = 30; page * 4096 < big.logged.store.length; page += 10) { put({ store: big.logged.store.subarray(0, page * 4096 + inside), log: big.logged.log }); const answers = [await told(), await told(), await told()].join(" | "); seen[answers] = (seen[answers] ?? 0) + 1; if (!answers.endsWith("REFUSED Damaged")) wrong += 1; } console.log("cut short beside its log", inside, JSON.stringify(seen)); }
fs.rmSync(directory, { recursive: true });
console.log("wrong answers", wrong);
process.exitCode = wrong === 0 ? 0 : 1;
