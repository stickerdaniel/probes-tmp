import { plugin } from "bun";

const limit = process.env["PING_LIMIT"] ?? "default";

if (limit !== "default")
  plugin({
    name: "ping-limit",
    setup: (build) =>
      build.onLoad({ filter: /packages[\\/]actions[\\/]client\.ts$/ }, async ({ path }) => {
        const source = await Bun.file(path).text();
        const changed = source.replace("makeProtocolSocket({ retryPolicy", `makeProtocolSocket({ pingTimeout: "${limit}", retryPolicy`);
        if (changed === source) throw new Error("The client has another form.");
        return { contents: changed, loader: "ts" };
      }),
  });
