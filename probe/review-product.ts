import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { Carrier } from "@ownmcp/mirror/carrier";
import { credentialId, Credentials, layerFor } from "@ownmcp/mirror/credential";
import { Unicode } from "@ownmcp/mirror/unicode";
import { Context, Effect, Layer, Result, Scope } from "effect";
import { Reactivity } from "effect/reactivity";
import { keychainOf, lock, newDefaultOf, privateKeychain, security, unlock } from "../../../packages/mirror/test/keychain.ts";
import { layerAccountRegistry } from "../src/account-registry.ts";
import { AccountRegistry } from "../src/accounts.ts";
import { DeviceStores, DispatchJournal, layerPlatform } from "../src/platform.ts";
import { fileCredentials, nativeCarrier, placeAt, unicode } from "./mirror-start.ts";

const home = process.env["HOME"] ?? "";
const dry = process.env["DRY"] === "1";
const root = path.join(home, "data");
mkdirSync(root, { recursive: true });
const [a, b] = ["review000001", "review000002"] as const;
const A = keychainOf(home);
const B = newDefaultOf(home);
const say = (step: string, value: unknown) => console.log(`${step}: ${JSON.stringify(value)}`);
const credentials = dry ? Layer.succeed(Credentials)(fileCredentials(root)) : layerFor();
const place = { ...placeAt(root), journalServices: Layer.mergeAll(Layer.succeed(Carrier)(nativeCarrier), credentials, Reactivity.layer) };
type Services = DeviceStores | DispatchJournal;
const registry = Effect.runSync(Scope.provide(Effect.map(Layer.build(layerAccountRegistry(root)), (context) => Context.get(context, AccountRegistry)), Scope.makeUnsafe()));
const platform = <A>(use: (context: Context.Context<Services>) => Effect.Effect<A>) =>
  Effect.runPromise(Effect.scoped(Effect.flatMap(Layer.build(layerPlatform(place).pipe(Layer.provide(Layer.succeed(AccountRegistry)(registry)))), use)).pipe(Effect.provideService(Unicode, unicode)));
const told = <A>(work: Effect.Effect<A, unknown>) => Effect.map(Effect.result(work), (result) => (Result.isFailure(result) ? { failed: result.failure } : (result.success ?? "done")));
const call = (context: Context.Context<Services>) => told(Context.get(context, DispatchJournal).use(() => Effect.succeed("answered")));
const looked = (context: Context.Context<Services>) => Effect.map(Context.get(context, DeviceStores).look, (seen) => Object.fromEntries(seen.map(({ store, state, canRenew }) => [store, `${state}${canRenew ? ", start without it is offered" : ""}`])));
const connect = (context: Context.Context<Services>, account: string) =>
  told(Effect.gen(function* () {
    const stores = Context.get(context, DeviceStores);
    yield* stores.create(account, "g1");
    const enrolled = yield* registry.enrol(account, "not-installed", "several");
    if (enrolled._tag !== "Done") return yield* Effect.fail(enrolled);
    yield* stores.admit(account, "g1");
  }));
const erase = (context: Context.Context<Services>, account: string) =>
  told(Effect.gen(function* () {
    say("disconnect", yield* told(registry.apply(account, { _tag: "Disconnect" })));
    say("delete", yield* told(registry.apply(account, { _tag: "Delete" })));
    return yield* Context.get(context, DeviceStores).erase(account, ["mirror", "browser"]);
  }));
const inFile = async (file: string, account: string) => ((await security(home, "find-generic-password", "-s", "dev.ownmcp.desktop", "-a", credentialId({ purpose: "mirror", account, generation: "g1" }), file)).code === 0 ? "there" : "not there");
const defaulted = (file: string) => security(home, "default-keychain", "-d", "user", "-s", file);
const newDefaultKeychain = async (home: string) => {
  await security(home, "create-keychain", "-p", "ownmcp-test", B);
  await security(home, "set-keychain-settings", B);
  await security(home, "default-keychain", "-d", "user", "-s", B);
  await security(home, "unlock-keychain", "-p", "ownmcp-test", B);
  say("search list that macOS made", (await security(home, "list-keychains", "-d", "user")).stdout.trim().split("\n").map((line) => path.basename(line.trim().replaceAll('"', ""))));
};
const later = (step: string) => Bun.spawn([process.execPath, import.meta.path, step], { stdout: "inherit", stderr: "inherit" }).exited;

const scenarios: Record<string, () => Promise<unknown>> = {
  dry: () => platform((context) => Effect.gen(function* () {
    say("connect", yield* connect(context, a));
    say("connect", yield* connect(context, b));
    say("call", yield* call(context));
    say("look", yield* looked(context));
    say("erase", yield* erase(context, b));
  })),
  start: () => platform((context) => Effect.gen(function* () { say("  look", yield* looked(context)); say("  call", yield* call(context)); })),
  connectTwo: () => platform((context) => Effect.gen(function* () { say("connect", yield* connect(context, a)); say("connect", yield* connect(context, b)); })),
  eraseB: () => platform((context) => Effect.gen(function* () { say("  look", yield* looked(context)); say("  delete the data of the second account", yield* erase(context, b)); })),
  renewJournal: () => platform((context) => Effect.gen(function* () { say("  look", yield* looked(context)); say("  start without it", yield* told(Context.get(context, DeviceStores).renew("journal"))); say("  look", yield* looked(context)); })),
  "deletion, key in a Keychain that is away": async () => {
    await privateKeychain(home);
    await platform((context) => Effect.gen(function* () { say("connect 1", yield* connect(context, a)); }));
    await newDefaultKeychain(home);
    await platform((context) => Effect.gen(function* () { say("connect 2 with default B", yield* connect(context, b)); }));
    await defaulted(A);
    say("key of account 2 in A, B", [await inFile(A, b), await inFile(B, b)]);
    renameSync(B, `${B}.away`);
    await later("eraseB");
    renameSync(`${B}.away`, B);
    say("B is back, key of account 2 in B", await inFile(B, b));
  },
  "the default B is locked, all keys in the open A": async () => {
    await privateKeychain(home);
    await platform((context) => Effect.gen(function* () { say("connect 1", yield* connect(context, a)); say("connect 2", yield* connect(context, b)); }));
    await newDefaultKeychain(home);
    await lock(home, B);
    await platform((context) => Effect.gen(function* () {
      say("look", yield* looked(context));
      say("call", yield* call(context));
      say("delete account 2", yield* erase(context, b));
      say("key of account 2 in A", yield* Effect.promise(() => inFile(A, b)));
      yield* Effect.promise(() => unlock(home, B));
      say("B unlocked, finish", yield* told(Context.get(context, DeviceStores).finish(b)));
      say("key of account 2 in A", yield* Effect.promise(() => inFile(A, b)));
    }));
  },
  "both locked at the start, then only A with the keys is unlocked": async () => {
    await privateKeychain(home);
    await platform((context) => Effect.gen(function* () { say("connect 1", yield* connect(context, a)); }));
    await newDefaultKeychain(home);
    await lock(home, B);
    await lock(home, A);
    await platform((context) => Effect.gen(function* () {
      say("both locked, call", yield* call(context));
      yield* Effect.promise(() => unlock(home, A));
      say("A unlocked, calls", [yield* call(context), yield* call(context)]);
      say("A unlocked, look", yield* looked(context));
      yield* Effect.promise(() => unlock(home, B));
      say("B unlocked too, call", yield* call(context));
    }));
    await lock(home, B);
    console.log("a new process with the same state, A open and B locked");
    await later("start");
  },
  "the journal key in a Keychain that is away, A before B in the list": async () => {
    await privateKeychain(home);
    await platform((context) => Effect.gen(function* () { say("connect 1", yield* connect(context, a)); }));
    await newDefaultKeychain(home);
    renameSync(A, `${A}.away`);
    await later("renewJournal");
    renameSync(`${A}.away`, A);
    console.log("A is back");
    await later("start");
  },
};
await scenarios[process.argv[2] ?? ""]?.();
process.exit(0);
