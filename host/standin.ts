import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { readPreface } from "@ownmcp.dev/protocol/interface";
import { Effect, Exit, Scope } from "effect";
import { endpoint } from "../src/endpoint.ts";
import type { Duplex } from "../src/session.ts";
import { Transport } from "../src/transport.ts";

const say = (event: string, more: object = {}) => console.log(JSON.stringify({ at: Date.now(), event, ...more }));
let last: Duplex | undefined;
const accept = async (duplex: Duplex) => {
  const routed = await Effect.runPromise(readPreface(duplex.readable));
  last = duplex;
  say("linked", { route: routed.route });
  let held: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of routed.readable) {
      held.push(Buffer.from(chunk));
      size += chunk.length;
      for (;;) {
        if (size < 4) break;
        const first = held[0]!;
        const header = first.length >= 4 ? first : Buffer.concat(held);
        const length = header.readUInt32LE(0);
        if (size < length + 4) break;
        const all = Buffer.concat(held);
        const body = all.subarray(4, 4 + length);
        say("frame", { header: all.subarray(0, 4).toString("hex"), length, sha256: createHash("sha256").update(body).digest("hex") });
        held = [all.subarray(4 + length)];
        size = held[0]!.length;
      }
    }
    say("ended");
  } catch (error) {
    say("broken", { error: String(error) });
  }
};
const scope = Effect.runSync(Scope.make());
await Effect.runPromise(
  Effect.flatMap(endpoint, (target) => Transport.use((transport) => transport.listen(target, (duplex) => void accept(duplex).catch((error) => say("refused", { error: String(error) })), () => undefined))).pipe(Effect.provide(Transport.layer), Scope.provide(scope)),
);
say("listening");
for await (const line of createInterface({ input: process.stdin })) {
  const size = Number(line);
  const [head, tail] = ['{"a":"', '",\r\n\n\r"b":1}'];
  const body = Buffer.from(size < 24 ? `{"a":"${"x".repeat(size - 8)}"}` : `${head}${"x".repeat(size - head.length - tail.length)}${tail}`);
  const frame = Buffer.alloc(size + 4);
  frame.writeUInt32LE(size, 0);
  body.copy(frame, 4);
  await last?.write(frame).then(() => say("wrote", { size }), (error) => say("write failed", { size, error: String(error) }));
}
await Effect.runPromise(Scope.close(scope, Exit.void));
process.exit(0);
