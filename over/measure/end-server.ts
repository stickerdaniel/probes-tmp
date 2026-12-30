import http from "node:http";
import { bodyByte, say } from "./lib.ts";

const [, , , text = "{}"] = process.argv;
const { total, kind }: { readonly total: number; readonly kind: "stream" | "callback" } = JSON.parse(text);

if (kind === "stream") {
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    idleTimeout: 0,
    fetch: (request) => {
      if (new URL(request.url).pathname === "/again") return new Response("again");
      let given = 0;
      return new Response(
        new ReadableStream<Uint8Array>(
          {
            pull: (controller) => {
              if (given >= total) {
                say({ e: "asked" });
                return controller.close();
              }
              const size = given === 0 ? total % 65_536 || 65_536 : 65_536;
              given += size;
              controller.enqueue(new Uint8Array(size).fill(bodyByte));
            },
            cancel: () => say({ e: "cancel" }),
          },
          { highWaterMark: 0 },
        ),
      );
    },
  });
  say({ e: "port", port: server.port });
} else {
  const server = http.createServer((request, response) => {
    let given = 0;
    const next = () => {
      const size = Math.min(1024 * 1024, total - given);
      given += size;
      response.write(new Uint8Array(size).fill(bodyByte), () => {
        if (given < total) return next();
        say({ e: "asked" });
        request.socket.end();
      });
    };
    next();
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    say({ e: "port", port: typeof address === "object" ? address?.port : undefined });
  });
}
