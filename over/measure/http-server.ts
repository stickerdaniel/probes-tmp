import { bodyByte, freeze, quietTurns, released, say, turn } from "./lib.ts";

type Options = {
  readonly source?: "pull" | "direct";
  readonly first?: number;
  readonly piece: number;
  readonly limit?: number;
  readonly last?: number;
  readonly pushed?: { readonly count: number; readonly size: number };
  readonly rounds?: ReadonlyArray<"nothing-read" | "margin" | "last">;
  readonly atStuck?: "error" | "close" | "stay";
  readonly atLimit?: "close" | "error" | "freeze" | "stay";
};

const [, , folder = "", text = "{}"] = process.argv;
const options: Options = JSON.parse(text);
process.on("uncaughtException", () => undefined);
process.on("unhandledRejection", () => undefined);

const bytes = (size: number) => new Uint8Array(size).fill(bodyByte);

type Control = { readonly give: (bytes: Uint8Array) => void; readonly fail: () => void; readonly finish: () => void };

const body = () => {
  let given = 0;
  let before = 0;
  let asks = 0;
  let round = 0;
  let freezeNext: string | undefined;
  let giveLast = false;
  let over = false;
  let control: Control;
  let written: unknown;
  const give = (size: number) => {
    before = given;
    given += size;
    control.give(bytes(size));
  };
  const stuck = async () => {
    for (let last = asks, still = 0; still < quietTurns; ) {
      await turn();
      still = asks === last ? still + 1 : 0;
      last = asks;
    }
  };
  const rounds = async () => {
    for (const kind of options.rounds ?? []) {
      await stuck();
      const name = `go-${round}`;
      if (kind === "nothing-read") {
        say({ e: "stuck", round, given, before });
        freeze(folder, name);
      } else {
        giveLast = kind === "last";
        freezeNext = name;
        say({ e: "margin", round, given });
        while (!released(folder, name)) await turn();
      }
      round += 1;
    }
    say({ e: "done" });
  };
  const ending = async () => {
    await stuck();
    if (options.pushed !== undefined)
      for (let count = 0; count < options.pushed.count; count += 1) {
        given += options.pushed.size;
        control.give(bytes(options.pushed.size));
      }
    over = true;
    if (options.atStuck === "error") control.fail();
    if (options.atStuck === "close") control.finish();
    for (let count = 0; count < quietTurns; count += 1) await turn();
    say({ e: "ended", given, open: server.pendingRequests });
    if (options.atStuck !== "stay") freeze(folder, "go-end");
  };
  const begin = () => {
    if (options.rounds !== undefined) void rounds();
    if (options.atStuck !== undefined) void ending();
  };
  const next = () => {
    if (over) return;
    asks += 1;
    if (giveLast) {
      giveLast = false;
      return give(options.last ?? options.piece);
    }
    if (freezeNext !== undefined) {
      const name = freezeNext;
      freezeNext = undefined;
      say({ e: "asked", round, given });
      freeze(folder, name);
    }
    if (options.limit !== undefined && given >= options.limit) {
      over = true;
      say({ e: "asked", round: -1, given });
      if (options.atLimit === "error") control.fail();
      if (options.atLimit === "error" || options.atLimit === "freeze") freeze(folder, "go-end");
      if (options.atLimit === "close" || options.atLimit === "freeze") control.finish();
      return;
    }
    give(given === 0 && options.first !== undefined ? options.first : options.piece);
  };
  const cancel = () => say({ e: "cancel" });
  if (options.source === "direct")
    return new ReadableStream<Uint8Array>({
      type: "direct",
      pull: async (controller) => {
        control = { give: (chunk) => (written = controller.write(chunk)), fail: () => void controller.close(new Error("ended")), finish: () => void controller.end() };
        begin();
        while (!over) {
          next();
          await written;
        }
        await new Promise<never>(() => undefined);
      },
      cancel,
    });
  return new ReadableStream<Uint8Array>(
    {
      start: (controller) => {
        control = { give: (chunk) => controller.enqueue(chunk), fail: () => controller.error(new Error("ended")), finish: () => controller.close() };
        begin();
      },
      pull: next,
      cancel,
    },
    { highWaterMark: 0 },
  );
};

const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  idleTimeout: 0,
  error: () => new Response("error"),
  fetch: (request) => {
    request.signal.addEventListener("abort", () => say({ e: "abort" }));
    return new Response(body());
  },
});
say({ e: "port", port: server.port });
