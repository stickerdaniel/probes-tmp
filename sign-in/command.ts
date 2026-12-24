import path from "node:path";
import { actionCommands } from "@ownmcp/actions/cli";
import { actions } from "@ownmcp/actions/registry";
import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Effect } from "effect";
import { Command } from "effect/cli";
import { type Endpoint, socketIn } from "../src/endpoint.ts";
import { callerOver } from "../src/rpc.ts";
import { connect } from "../src/transport.ts";
import { currentUserSid } from "../src/windows/pipe.ts";

const [at = "", ...args] = process.argv.slice(2);

const endpoint: Endpoint = process.platform === "win32" ? { kind: "pipe", path: at, owner: currentUserSid() } : socketIn(path.dirname(at));

const call = (name: string, input: unknown) =>
  Effect.scoped(
    Effect.gen(function* () {
      const duplex = yield* Effect.acquireRelease(connect(endpoint), (held) => Effect.sync(() => (held === "absent" ? undefined : held.destroy())));
      if (duplex === "absent") return yield* Effect.die(new Error("The engine does not listen."));
      return yield* (yield* callerOver(duplex, actions, "command"))(name, input);
    }),
  );

BunRuntime.runMain(Command.runWith(Command.make("ownmcp").pipe(Command.withSubcommands(actionCommands(actions, call))), { version: "0.0.0" })(args).pipe(Effect.provide(BunServices.layer)));
