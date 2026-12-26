import { mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { Carrier } from "@ownmcp/mirror/carrier";
import { Credentials, layerFor } from "@ownmcp/mirror/credential";
import { Unicode } from "@ownmcp/mirror/unicode";
import { Context, Effect, Layer, Result } from "effect";
import { Reactivity } from "effect/reactivity";
import { keychainOf, lock, privateKeychain, security, unlock } from "../../../packages/mirror/test/keychain.ts";
import { AccountRegistry, unreadRegistry } from "../src/accounts.ts";
import { DeviceStores, DispatchJournal, layerPlatform } from "../src/platform.ts";
import { nativeCarrier, placeAt, unicode } from "./mirror-start.ts";

const home = process.env["HOME"] ?? "";
const root = path.join(home, "data");
mkdirSync(root, { recursive: true });

const script = `ObjC.import("CoreGraphics");
const list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID));
let count = 0;
for (let index = 0; index < list.count; index++) if (ObjC.unwrap(list.objectAtIndex(index).objectForKey("kCGWindowOwnerName")) === "SecurityAgent") count++;
count`;
const dialogs = () => Number(Bun.spawnSync(["osascript", "-l", "JavaScript", "-e", script]).stdout.toString());
const files = () => readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".db")).toSorted();
const items = async (file = keychainOf(home)) => (await security(home, "dump-keychain", file)).stdout.split('"svce"<blob>="dev.ownmcp.desktop"').length - 1;

const place = { ...placeAt(root), journalServices: Layer.mergeAll(Layer.succeed(Carrier)(nativeCarrier), layerFor(), Reactivity.layer) };
const platform = <A>(use: (context: Context.Context<DeviceStores | DispatchJournal>) => Effect.Effect<A>) =>
  Effect.runPromise(Effect.scoped(Effect.flatMap(Layer.build(layerPlatform(place).pipe(Layer.provide(Layer.succeed(AccountRegistry)({ ...unreadRegistry, known: Effect.succeed([]) })))), use)).pipe(Effect.provideService(Unicode, unicode)));
const timed = <A>(work: Effect.Effect<A, { readonly _tag: string }>) =>
  Effect.gen(function* () {
    const started = performance.now();
    const result = yield* Effect.result(work);
    return `${Result.isFailure(result) ? result.failure._tag : "done"} in ${Math.round(performance.now() - started)} ms`;
  });
const call = (context: Context.Context<DispatchJournal>) => timed(Context.get(context, DispatchJournal).use(() => Effect.succeed("answered")));
const say = (step: string, value: unknown) => console.log(JSON.stringify({ step, value }));

const second = path.join(home, "Library", "Keychains", "ownmcp-second.keychain-db");
if (process.argv[2] === "unrelated") {
  say("search list", (await security(home, "list-keychains", "-d", "user")).stdout.trim().split("\n").map((line) => path.basename(line.trim().replaceAll('"', ""))));
  await platform((context) =>
    Effect.gen(function* () {
      const stores = Context.get(context, DeviceStores);
      say("an unrelated locked Keychain", { calls: yield* Effect.all([call(context), call(context)]), second: yield* timed(Effect.andThen(stores.create("b", "g1"), stores.admit("b", "g1"))), dialogs: dialogs() });
    }),
  );
  process.exit(0);
}
if (process.argv[2] !== "second") {
const remove = await privateKeychain(home);
await lock(home);
await platform((context) =>
  Effect.gen(function* () {
    const stores = Context.get(context, DeviceStores);
    const connect = Effect.andThen(stores.create("a", "g1"), stores.admit("a", "g1"));
    say("first account, locked", { connect: yield* timed(connect), files: files(), dialogs: dialogs() });
    yield* Effect.promise(() => unlock(home));
    say("items made while locked", yield* Effect.promise(() => items()));
    say("first account, unlocked, same run", { connect: yield* timed(connect), call: yield* call(context), files: files(), items: yield* Effect.promise(() => items()), dialogs: dialogs() });
  }),
);
await lock(home);
await platform((context) =>
  Effect.gen(function* () {
    say("restart, locked", { calls: yield* Effect.all([call(context), call(context), call(context)]), dialogs: dialogs() });
    yield* Effect.promise(() => unlock(home));
    say("unlocked, next call", { calls: yield* Effect.all([call(context), call(context)]), dialogs: dialogs() });
  }),
);
for (const words of [["create-keychain", "-p", "second", second], ["unlock-keychain", "-p", "second", second], ["set-keychain-settings", second], ["list-keychains", "-d", "user", "-s", second, keychainOf(home)], ["default-keychain", "-d", "user", "-s", second]]) await security(home, ...words);
await lock(home);
const child = Bun.spawn([process.execPath, import.meta.path, "second"], { stdout: "inherit", stderr: "inherit" });
await child.exited;
await security(home, "delete-keychain", second);
await remove();
process.exit(0);
}
say("default Keychain", (await security(home, "default-keychain", "-d", "user")).stdout.trim());
say("keyring", (await Effect.runPromise(Effect.flatMap(Credentials, (credentials) => credentials.keyring).pipe(Effect.provide(layerFor())))));
const list = (...files: ReadonlyArray<string>) => security(home, "list-keychains", "-d", "user", "-s", ...files);
await platform((context) =>
  Effect.gen(function* () {
    say("five calls, the keys in a second, locked Keychain", { calls: yield* Effect.all([call(context), call(context), call(context), call(context), call(context)]), dialogs: dialogs() });
    const stores = Context.get(context, DeviceStores);
    say("explicit connect", { connect: yield* timed(Effect.andThen(stores.create("a", "g1"), stores.admit("a", "g1"))), dialogs: dialogs() });
    yield* Effect.promise(() => unlock(home));
    say("after the unlock, same process", { calls: yield* Effect.all([call(context), call(context)]), dialogs: dialogs() });
  }),
);
const third = path.join(home, "Library", "Keychains", "ownmcp-third.keychain-db");
for (const words of [["create-keychain", "-p", "third", third], ["set-keychain-settings", third], ["lock-keychain", third]]) await security(home, ...words);
await list(third, second, keychainOf(home));
await Bun.spawn([process.execPath, import.meta.path, "unrelated"], { stdout: "inherit", stderr: "inherit" }).exited;
await security(home, "delete-keychain", third);
process.exit(0);
