import { describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import promises from "node:fs/promises";
import path from "node:path";
import type { LocalClient } from "@ownmcp/actions/clients";
import type { Grant } from "@ownmcp/contracts/grant";
import { Deferred, Effect, Fiber, Layer, Option, Result, Schedule, Schema } from "effect";
import { type Client, connected } from "../test/actions-client.ts";
import { layerNoPlatform } from "../test/admission-seams.ts";
import { claudeOn, configuratorIn, definition, destinationIn, installationOf, installExtension, installVendor, type Options, prepareDirectory, readOnlySettingsIn, type Root, rootIn, vendorCalls } from "../test/configurator-fixture.ts";
import { noEdit } from "../test/grants.ts";
import { onDisk } from "../test/full-disk.ts";
import { scratch } from "../test/harness.ts";
import { windowsPlacesHere } from "../test/windows-places.ts";
import { layerActionsFor } from "./actions.ts";
import { ClientConfigurator, type Configurator, type Point } from "./clients/configurator.ts";
import { unsupportedBy } from "./clients/layer.ts";
import { layerDeviceActivity } from "./device-activity.ts";
import { type ActionCaller, actingAs, closedGrant, type Entries, freshGrant, layerProfiles, owner, Profiles, stdio } from "./profiles.ts";

const store = () => path.join(scratch("client-connect"), "profiles.json");

const answered = <A, E>(file: string, configurator: Configurator, program: (client: Client) => Effect.Effect<A, E>, caller: ActionCaller = owner) =>
  Effect.scoped(Effect.flatMap(connected, program)).pipe(
    Effect.provide(layerActionsFor(caller).pipe(Layer.provideMerge(Layer.mergeAll(layerProfiles(file).pipe(Layer.provide(layerNoPlatform)), layerNoPlatform, layerDeviceActivity(`${file}.activity`))))),
    Effect.provideService(ClientConfigurator, Effect.succeed(configurator)),
  );

const served = async <A, E>(file: string, program: (client: Client) => Effect.Effect<A, E>, entries: Entries = {}, caller: ActionCaller = owner) => {
  const launched: [string, string][] = [];
  const configurator: Configurator = {
    profilesIn: ({ id }) => Effect.succeed({ named: entries[id] ?? [], unread: false }),
    registration: () => Effect.succeed({ state: "unknown" }),
    connect: ({ client, profile, ready = Effect.void }) => Effect.as(ready, (launched.push([client.id, profile]), { state: "already_configured" as const, destination: "" })),
    undo: () => Effect.succeed({ state: "already_absent", destination: "" }),
    reconcile: Effect.void,
  };
  return { answer: await Effect.runPromise(answered(file, configurator, program, caller)), launched };
};

const onDevice = <A, E>(where: Root, program: (client: Client) => Effect.Effect<A, E>, profiles = path.join(where.data, "profiles.json"), options: Options = {}) =>
  Effect.runPromise(Effect.scoped(Effect.flatMap(configuratorIn(where, options), (configurator) => answered(profiles, configurator, program))));

const listed = (client: Client) => Effect.map(client["client list"]({}), ({ profiles }) => profiles.map(({ id, desktopControl }) => [id, desktopControl]));

const grantOf = (client: Client, profile: string) => client["client access"]({ principal: stdio(profile) });


test("REVIEW GONE ACTION the caller of client connect goes away during the first save, then another assistant is used", async () => {
  const work = stdio("work");
  const file = store();
  fs.writeFileSync(file, JSON.stringify({ profiles: [{ id: "default", desktopControl: true }, { id: "work", desktopControl: true, disconnected: true }], grants: [freshGrant(stdio("default")), freshGrant(work)], chosen: { "claude-code": "work" }, connected: { "claude-code": [] } }));
  const look = (client: Client) => Effect.gen(function* () {
    const { profiles } = yield* client["client list"]({});
    const { attempts } = yield* client["activity device"]({});
    return { listed: profiles.map(({ id, disconnected }) => `${id} ${disconnected === true ? "disconnected" : "connected"}`), grant: (yield* Profiles.use(({ grant }) => grant(work))).selection.kind, activity: attempts.map(({ action, outcome }) => [action, outcome]) };
  });
  const { rename } = promises;
  const [reached, release] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  let saves = 0;
  const spy = spyOn(promises, "rename").mockImplementation(async (from, to) => {
    if (to === file) {
      saves += 1;
      if (saves === 1) { reached.resolve(); await release.promise; }
    }
    return rename(from, to);
  });
  const { answer, launched } = await served(file, (client) =>
    Effect.gen(function* () {
      const connecting = yield* Effect.forkChild(client["client connect"]({ client: "claude-code", profile: "work" }));
      yield* Effect.promise(() => reached.promise);
      const leaving = yield* Effect.forkChild(Fiber.interrupt(connecting), { startImmediately: true });
      yield* Effect.sleep(50);
      release.resolve();
      yield* Fiber.join(leaving);
      yield* Effect.sleep(100);
      const gone = { ...(yield* look(client)), saves };
      yield* Profiles.use((profiles) => profiles.used("default", Option.none()));
      return { gone, later: { ...(yield* look(client)), saves } };
    }).pipe(Effect.ensuring(Effect.sync(() => spy.mockRestore()))),
  );
  const restarted = (await served(file, look)).answer;
  console.log(`GONE ACTION ${JSON.stringify({ launched, ...answer, restarted }, null, 1)}`);
  expect({ gone: answer.gone.grant, restarted: restarted.grant }).toEqual({ gone: "namedAccounts", restarted: "namedAccounts" });
}, 30_000);
