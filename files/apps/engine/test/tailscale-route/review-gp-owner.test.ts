import { afterEach, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import type { Grant, GrantSave, Level } from "@ownmcp/contracts/grant";
import { authorize, type CurrentTool, type Resource } from "@ownmcp/core/grant";
import { Context, Deferred, Effect, Exit, Layer, Option, Result } from "effect";
import { accountsOf } from "../admission-seams.ts";
import { noEdit } from "../grants.ts";
import { type CommitFailure, enrolmentOf, type FixtureOptions, scriptedLease, sourceWith } from "../platform-engine.ts";
import { scratch } from "../harness.ts";
import { installationIn } from "../../src/clients/installation.ts";
import { platformOf } from "../../src/engine.ts";
import { Accounts, PlatformTools } from "../../src/admission.ts";
import { fencedFor } from "../../src/policy.ts";
import { type Caller, freshGrant, revisionOf, stdio, tailscale } from "../../src/profiles.ts";
import { Registrations } from "../../src/registrations.ts";
import { IssuerStore } from "../../src/tailscale-route/issuer/issuer.ts";
import { closeRoutes, registrations, within as inTime } from "./harness.ts";
import { accessOf, binding, issuerAt, moving, secrets } from "./issuer.ts";

afterEach(closeRoutes);

const account: Resource = { kind: "account", account: "a", integration: "site" };

const other: Resource = { kind: "account", account: "b", integration: "site" };

const tools: ReadonlyArray<CurrentTool> = [{ name: "site_send", effect: "write", integration: "site" }];

const inventory = Effect.succeed({ resources: [account, other], tools, unseen: [], absent: [], uninstalled: [] });

const platform = Layer.mergeAll(accountsOf([account, other]), Layer.succeed(PlatformTools)({ current: Effect.succeed(tools) }));

const callerOf = (name: "A" | "B") => ({ _tag: "Registration", ...registrations[name] }) as const;

const engineAt = async (options: FixtureOptions = {}) => {
  const root = scratch("issuer");
  const file = path.join(root, "profiles.json");
  fs.writeFileSync(file, JSON.stringify({ profiles: [{ id: "default", desktopControl: true }], grants: [freshGrant(stdio("default"))] }));
  const { lease } = scriptedLease(() => Effect.die(new Error("No test here reaches a site.")));
  const { promise, resolve } = Promise.withResolvers<Context.Context<Layer.Success<ReturnType<typeof platformOf>>>>();
  const store = await issuerAt(root, options, moving(), (place) =>
    Effect.gen(function* () {
      const engine = yield* Effect.orDie(Layer.build(platformOf(place, installationIn(root), enrolmentOf(sourceWith([]), lease), () => Effect.void)));
      resolve(Context.merge(engine, yield* Layer.build(platform)));
      return Context.get(engine, IssuerStore);
    }),
  );
  const context = await promise;
  const within = <A, E>(effect: Effect.Effect<A, E, Accounts | PlatformTools>) => Effect.runPromise(Effect.provideContext(effect, context));
  await store.open("A");
  const held = Context.get(context, Registrations);
  const writes = (caller: Caller, use: Effect.Effect<void> = Effect.void) =>
    within(
      Effect.flatMap(fencedFor(caller), (fenced) =>
        Effect.result(fenced((current) => Effect.andThen(use, Effect.map(Effect.fromResult(authorize(current, { tool: "site_send", account: "a" })), () => "allowed" as const)))),
      ),
    ).then(Result.match({ onFailure: ({ _tag }) => _tag, onSuccess: (answer) => answer }));
  const handoff = async (caller: Caller) => {
    const [reached, released] = [Deferred.makeUnsafe<void>(), Deferred.makeUnsafe<void>()];
    const answer = writes(caller, Effect.andThen(Deferred.succeed(reached, undefined), Deferred.await(released)));
    await Effect.runPromise(Deferred.await(reached));
    return { answer, release: () => void Deferred.doneUnsafe(released, Exit.void) };
  };
  const levelled = (level: Level, fields: Partial<Grant> = {}): Grant => ({ ...freshGrant(tailscale(registrations.A)), selection: { kind: "allAccounts", defaultLevel: level }, ...fields });
  const saveOf = (grant: Grant, expectedRevision: string): GrantSave => ({ grant, expectedRevision, edit: noEdit });
  const save = async (grant: Grant) => {
    const { revision } = await store.run(held.access(registrations.A));
    return store.run(Effect.result(held.save(registrations.A, saveOf(grant, revision), inventory)));
  };
  return { ...store, file, context, held, writes, handoff, levelled, saveOf, save };
};


const otherOwner = { ...binding, node: "secret-other-node" };

const pending = async (path: "save" | "verify", bound: "other" | "first", fails: boolean, isHeld: boolean) => {
  let lose: CommitFailure | undefined;
  const samples: string[] = [];
  let sample = () => {};
  const engine = await engineAt({ commit: (file) => (file.endsWith("registrations.sqlite") ? lose : undefined), executed: (file, statement) => { if (file.endsWith("registrations.sqlite")) sample(); void statement; } });
  const { issuer, run, held, signIn, handoff, writes, ends, saveOf, passes } = engine;
  await signIn("B");
  const word = (name: "A" | "B") => { const { grant, generation } = Effect.runSync(held.current(registrations[name])); return `${name} ${grant.selection.kind === "allAccounts" ? grant.selection.defaultLevel : "closed"} ${generation ?? "none"}`; };
  const now = () => `${word("A")}, ${word("B")}, bearer A ${standing()}`;
  const bearer = Option.getOrThrow(await run(issuer.verify(accessOf("A"))));
  const standing = () => issuer.standingOf(bearer);
  const heard = await ends();
  const revision = (await run(held.access(registrations.B))).revision;
  const before = now();
  const running = isHeld ? await handoff(callerOf("A")) : undefined;
  lose = "before";
  const isBound = Exit.isSuccess(await run(Effect.exit(issuer.bind(otherOwner))));
  if (bound === "first") await run(Effect.exit(issuer.bind(binding)));
  const between = now();
  const during = await inTime(writes(callerOf("A")));
  if (!fails) lose = undefined;
  samples.length = 0;
  sample = () => { const seen = now(); if (samples.at(-1) !== seen) samples.push(seen); };
  const read: Grant = { ...freshGrant(tailscale(registrations.B)), selection: { kind: "allAccounts", defaultLevel: "read" } };
  const step = path === "save"
    ? inTime(run(Effect.result(held.save(registrations.B, saveOf(read, revision), inventory))), 4000).then((answer) => (Result.isSuccess(answer) ? "saved" : answer.failure._tag), (error) => String(error))
    : inTime(run(Effect.result(issuer.verify(accessOf("B")))), 4000).then((answer) => (Result.isSuccess(answer) ? answer.success._tag : answer.failure._tag), (error) => String(error));
  const answer = await step;
  sample();
  sample = () => {};
  const next = await inTime(writes(callerOf("A")));
  running?.release();
  const ran = running === undefined ? "none" : await inTime(running.answer);
  lose = undefined;
  const passed = Exit.match(await run(Effect.exit(issuer.verify(accessOf("A")))), { onSuccess: ({ _tag }) => _tag, onFailure: () => "fails" });
  void passes;
  return { answer, before, isBound, between, during, samples: [...samples], next, ran, heard: heard.map(({ registration, ended }) => `${registration.clientId.at(-1)} ${ended}`), last: { now: now(), passed } };
};

test("REVIEW OWNER a save that carries the comparison of the owner beside another registration", async () => {
  const all: Record<string, Awaited<ReturnType<typeof pending>>> = {};
  for (const bound of ["other", "first"] as const) for (const fails of [false, true]) for (const isHeld of [false, true]) for (const by of ["save", "verify"] as const) all[`${bound} owner, comparison ${fails ? "fails" : "works"}, call ${isHeld ? "runs" : "none"}, by ${by}`] = await pending(by, bound, fails, isHeld);
  console.log(`OWNER ${JSON.stringify(all, null, 1)}`);
  const problems: string[] = [];
  for (const [name, seen] of Object.entries(all)) {
    const aIn = (text: string) => text.split(", ")[0] ?? "";
    const [open] = seen.before.split(", ");
    if (aIn(seen.between) !== "A closed none") problems.push(`${name}: A is open before the comparison`);
    if (seen.during === "allowed") problems.push(`${name}: a call of A passes before the comparison`);
    for (const each of seen.samples) if (![open, "A closed none"].includes(aIn(each) as string)) problems.push(`${name}: A shows ${each}`);
    if (name.startsWith("other") && (seen.next === "allowed" || seen.samples.some((each) => aIn(each) === open))) problems.push(`${name}: A is open under another owner`);
    if (seen.answer.startsWith("Error")) problems.push(`${name}: ${seen.answer}`);
    if (name.startsWith("first") && name.includes("works") && aIn(seen.last.now) !== open) problems.push(`${name}: A is not back`);
  }
  expect(problems).toEqual([]);
}, 240_000);

const random = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

test.each([1, 2, 3, 4])("REVIEW RACE of saves, calls, ends, sign-ins and owners, seed %s", async (seed) => {
  const next = random(seed);
  let failing = false;
  const engine = await engineAt({ commit: (file) => (failing && file.endsWith("registrations.sqlite") && next() < 0.3 ? "before" : undefined) });
  const { issuer, run, held, signIn, context, exchange, saveOf } = engine;
  await signIn("B");
  const problems = new Map<string, number>();
  const problem = (what: string) => void problems.set(what, (problems.get(what) ?? 0) + 1);
  const names = ["A", "B"] as const;
  const tally: Record<string, number> = {};
  const count = (what: string) => void (tally[what] = (tally[what] ?? 0) + 1);
  const stated = (name: "A" | "B", n: number): Grant => ({ ...freshGrant(tailscale(registrations[name])), newTools: "off", known: [`k${n}`], selection: { kind: "allAccounts", defaultLevel: n % 2 === 0 ? "read" : "readWrite" } });
  const isWhole = (grant: Grant) => grant.newTools === "level" || (grant.known.length === 1 && grant.selection.kind === "allAccounts" && grant.selection.defaultLevel === (Number(grant.known[0]?.slice(1)) % 2 === 0 ? "read" : "readWrite"));
  let serial = 0;
  const allowed = { A: new Set([revisionOf(freshGrant(tailscale(registrations.A)))]), B: new Set([revisionOf(freshGrant(tailscale(registrations.B)))]) };
  const pairs = new Map<string, string>();
  const isClosed = (grant: Grant) => grant.selection.kind === "namedAccounts";
  const saver = (name: "A" | "B") => Effect.gen(function* () {
    for (let i = 0; i < 40; i++) {
      const grant = stated(name, ++serial);
      const access = yield* Effect.result(held.access(registrations[name]));
      if (Result.isFailure(access)) { yield* Effect.sleep(2); continue; }
      const known = [...new Set([...access.success.grant.known, ...grant.known])].map((tool) => ({ name: tool, effect: "read" as const, integration: "site" }));
      const answer = yield* Effect.result(held.save(registrations[name], saveOf(grant, access.success.revision), Effect.as(Effect.yieldNow, { resources: [], tools: known, unseen: [], absent: [], uninstalled: [] })));
      count(Result.isSuccess(answer) ? "saved" : `save ${answer.failure._tag}`);
      if (Result.isSuccess(answer)) { allowed[name].clear(); allowed[name].add(answer.success.revision); } else if (answer.failure._tag === "OutcomeUnknown") allowed[name].add(revisionOf(grant));
      yield* Effect.sleep(1);
    }
  });
  const caller = (name: "A" | "B", wait: number) => Effect.gen(function* () {
    const fenced = yield* fencedFor(callerOf(name));
    for (let i = 0; i < 120; i++) {
      yield* Effect.exit(fenced((current) => Effect.gen(function* () {
        if (!("grant" in current)) return problem("a call without a grant");
        const { grant } = current;
        count(isClosed(grant) ? "closed region" : "open region");
        if (!isClosed(grant) && !isWhole(grant)) problem("half a grant");
        yield* Effect.sleep(wait);
        const after = yield* held.current(registrations[name]);
        const plain = yield* held.grant(registrations[name]);
        if (!isClosed(grant) && !isClosed(plain) && revisionOf(plain) !== revisionOf(grant)) problem("the grant changed inside a region");
        if (after.generation !== undefined) {
          const [key, value] = [`${name} ${after.generation}`, revisionOf(after.grant)];
          if (pairs.has(key) && pairs.get(key) !== value) problem("one number, two grants");
          pairs.set(key, value);
        }
      })));
      yield* Effect.sleep(1);
    }
  });
  const signing = (name: "A" | "B") => Effect.gen(function* () {
    for (let i = 1; i <= 25; i++) {
      yield* Effect.sleep(4);
      const found = yield* Effect.result(issuer.find(registrations[name]));
      if (Result.isFailure(found) || Option.isNone(found.success)) continue;
      const { generation, family } = found.success.value;
      if (next() < 0.5) count(`close ${(yield* Effect.exit(issuer.close(registrations[name])))._tag}`);
      else count(`start ${(yield* Effect.exit(issuer.start(exchange(name, { ...secrets(name, i), generation, family, code: `secret-code-${name}-${seed}-${i}` }))))._tag}`);
    }
  });
  const owners = Effect.gen(function* () {
    for (let i = 0; i < 20; i++) {
      yield* Effect.sleep(7);
      failing = true;
      if (seed % 2 === 0 && i === 19) { failing = false; count(`other owner ${(yield* Effect.exit(issuer.bind(otherOwner)))._tag}`); return; }
      count(`first owner ${(yield* Effect.exit(issuer.bind(binding)))._tag}`);
    }
    failing = false;
  });
  const work = Effect.all([...names.flatMap((name) => [saver(name), caller(name, 0), caller(name, 3), signing(name)]), owners], { concurrency: "unbounded", discard: true });
  await inTime(Effect.runPromise(Effect.provideContext(work, context) as Effect.Effect<void>), 60_000).catch((error) => problem(String(error)));
  failing = false;
  await run(Effect.exit(issuer.verify(accessOf("A"))));
  for (const name of names) {
    const access = await run(Effect.result(held.access(registrations[name])));
    if (Result.isSuccess(access) && !allowed[name].has(access.success.revision)) problem(`${name} holds a grant that nobody saved last`);
    count(`end ${name} ${Result.isSuccess(access) ? "held" : access.failure._tag}`);
  }
  console.log(`RACE ${seed} ${JSON.stringify({ tally, numbers: pairs.size, problems: Object.fromEntries(problems) })}`);
  expect(Object.fromEntries(problems)).toEqual({});
}, 120_000);
