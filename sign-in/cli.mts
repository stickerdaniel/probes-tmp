import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { actionCommands } from "@ownmcp/actions/cli";
import { connect } from "@ownmcp/actions/client";
import { actions } from "@ownmcp/actions/registry";
import { Effect } from "effect";
import { Command } from "effect/cli";
import { Socket } from "effect/socket";
import { once } from "node:events";
import { createConnection } from "node:net";
import { Writable } from "node:stream";

const [endpoint = "", ...args] = process.argv.slice(2);

const streams = async () => {
  const socket = createConnection(endpoint);
  await once(socket, "connect");
  socket.write("ownmcp rpc\n");
  const chunks: AsyncIterator<Uint8Array> = socket[Symbol.asyncIterator]();
  const readable = new ReadableStream<Uint8Array>({
    pull: async (controller) => {
      const { value, done } = await chunks.next();
      if (done === true) controller.close();
      else controller.enqueue(value);
    },
    cancel: () => void socket.destroy(),
  });
  return { readable, writable: Writable.toWeb(socket) };
};

const call = (name: string, input: unknown) =>
  Effect.promise(streams).pipe(
    Socket.fromTransformStream,
    Effect.flatMap((socket) => connect(socket, { face: "command" })),
    Effect.flatMap((client) => (client as unknown as Record<string, (input: unknown) => Effect.Effect<unknown>>)[name]!(input)),
    Effect.scoped,
  );

BunRuntime.runMain(Command.runWith(Command.make("ownmcp").pipe(Command.withSubcommands(actionCommands(actions, call))), { version: "0.0.0" })(args).pipe(Effect.provide(BunServices.layer)) as Effect.Effect<void>);
