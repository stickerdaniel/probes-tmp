import fs from "node:fs";
import path from "node:path";
import { actions, wholeWrite } from "@ownmcp/actions/registry";
import { qualifiedOperations } from "@ownmcp/actions/qualified";
import { Effect, Layer, Result } from "effect";
import { RpcClient, RpcServer } from "effect/rpc";
import { layerNoPlatform } from "./admission-seams.ts";
import { configuratorIn, definition, destinationIn, type Options, type Root, rootIn } from "./configurator-fixture.ts";
import { layerActionsFor } from "../src/actions.ts";
import { ClientConfigurator } from "../src/clients/configurator.ts";
import { buildsOf, qualifiedBy } from "../src/clients/layer.ts";
import { layerDeviceActivity } from "../src/device-activity.ts";
import { layerProfiles, owner } from "../src/profiles.ts";
import { system } from "../src/system.ts";

export const npm = process.env["PROBE_NPM"] ?? "/home/t3/probe-ownmcp-writers/npm";

export const real = (label: string) => {
  const where = rootIn(label);
  const bin = path.join(where.root, "home", ".local", "bin");
  fs.mkdirSync(bin, { recursive: true });
  for (const name of ["claude", "codex"]) fs.symlinkSync(path.join(npm, "node_modules", ".bin", name), path.join(bin, name));
  return where;
};

export const qualifies = (where: Root) => qualifiedBy(qualifiedOperations, system, buildsOf(system, where.surroundings));

const connected = Effect.gen(function* () {
  const onRequest = yield* wholeWrite(actions);
  const { client, write } = yield* RpcClient.makeNoSerialization(actions, { onFromClient: ({ message }): Effect.Effect<void> => server.write(0, message, { onRequest }) });
  const server = yield* RpcServer.makeNoSerialization(actions, { onFromServer: write });
  return client;
});

export type Client = Effect.Success<typeof connected>;

export const device = <A, E>(where: Root, program: (client: Client) => Effect.Effect<A, E>, options: Options = {}, profiles = path.join(where.data, "profiles.json")) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.flatMap(configuratorIn(where, { qualifies: qualifies(where), ...options }), (configurator) =>
        Effect.scoped(Effect.flatMap(connected, program)).pipe(
          Effect.provide(layerActionsFor(owner).pipe(Layer.provideMerge(Layer.mergeAll(layerProfiles(profiles).pipe(Layer.provide(layerNoPlatform)), layerNoPlatform, layerDeviceActivity(`${profiles}.activity`))))),
          Effect.provideService(ClientConfigurator, Effect.succeed(configurator)),
        ),
      ),
    ),
  );

export const fileOf = (where: Root, id: "claude-code" | "codex-cli") => destinationIn(where, definition(id));

export const put = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

export const short = (result: Result.Result<any, any>) => (Result.isSuccess(result) ? { state: result.success.state, reason: result.success.reason, changed: result.success.changed, withoutAccess: result.success.withoutAccess } : { error: result.failure._tag, details: result.failure.details?.map((d: any) => d.text) });

export const profilesOf = (client: Client) => Effect.map(client["client list"]({}), ({ profiles }) => Object.fromEntries(profiles.map(({ id, disconnected }) => [id, disconnected === true ? "closed" : "open"])));
