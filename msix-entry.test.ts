import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { actions, wholeWrite } from "@ownmcp/actions/registry";
import { Effect, Layer } from "effect";
import { RpcClient, RpcServer } from "effect/rpc";
import { layerNoPlatform } from "../test/admission-seams.ts";
import { configuratorIn, installationOf, rootIn } from "../test/configurator-fixture.ts";
import { layerActionsFor } from "./actions.ts";
import { ClientConfigurator } from "./clients/configurator.ts";
import { layerDeviceActivity } from "./device-activity.ts";
import { layerProfiles, owner } from "./profiles.ts";

const connected = Effect.gen(function* () {
  const onRequest = yield* wholeWrite(actions);
  const { client, write } = yield* RpcClient.makeNoSerialization(actions, { onFromClient: ({ message }): Effect.Effect<void> => server.write(0, message, { onRequest }) });
  const server = yield* RpcServer.makeNoSerialization(actions, { onFromServer: write });
  return client;
});

const usedAt = new Date(Date.now() - 86_400_000).toISOString();

const places = {
  "exe folder": (local: string, roaming: string) => path.join(roaming, "Claude"),
  "msix folder": (local: string) => path.join(local, "Claude-Data", "claude_pzs8sxrjxfjjc"),
};

for (const [place, folderIn] of Object.entries(places))
  for (const [kind, named, used] of [["work", ["--client-profile", "work"], true], ["default, used yesterday", [], true], ["default, never used", [], false]] as const)
    test(`${place}, ${kind}`, async () => {
      const where = rootIn("hand");
      const folder = folderIn(path.join(where.root, "local"), path.join(where.root, "roaming"));
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, "claude_desktop_config.json"), JSON.stringify({ mcpServers: { ownmcp: { command: where.command, args: [...named, "--installation", installationOf(where)] } } }));
      const file = path.join(where.data, "profiles.json");
      const seen = (id: string) => (used || id === "claude-desktop" ? { id, desktopControl: true, label: "claude-ai", usedAt } : { id, desktopControl: true });
      fs.writeFileSync(file, JSON.stringify({ profiles: ["default", "work", "claude-desktop"].map(seen), chosen: { "claude-desktop": "claude-desktop" }, connected: { "claude-desktop": ["claude-desktop"] } }));
      const result = await Effect.runPromise(
        Effect.scoped(
          Effect.flatMap(configuratorIn(where, { on: "win32", qualified: false }), (configurator) =>
            Effect.scoped(
              Effect.flatMap(connected, (client) =>
                Effect.gen(function* () {
                  const answer = yield* client["client undo"]({ client: "claude-desktop" });
                  const { profiles } = yield* client["client list"]({});
                  return { answer, open: profiles.filter(({ disconnected }) => disconnected !== true).map(({ id }) => id) };
                }),
              ),
            ).pipe(
              Effect.provide(layerActionsFor(owner).pipe(Layer.provideMerge(Layer.mergeAll(layerProfiles(file).pipe(Layer.provide(layerNoPlatform)), layerNoPlatform, layerDeviceActivity(`${file}.activity`))))),
              Effect.provideService(ClientConfigurator, Effect.succeed(configurator)),
            ),
          ),
        ),
      );
      const { state, reason, closedProfile, maybeByHand } = result.answer as Record<string, unknown>;
      console.log(`RESULT ${place} | entry names ${kind} | answer ${JSON.stringify({ state, reason, closedProfile, maybeByHand })} | still open ${result.open.join(", ")}`);
      expect(result.open).not.toContain("claude-desktop");
    }, 60000);
