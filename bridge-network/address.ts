import fs from "node:fs";
import tls from "node:tls";
import crypto from "node:crypto";

const dir = process.argv.at(-1) ?? "";
const read = (name: string) => fs.readFileSync(`${dir}/${name}`, "utf8");
const ca = read("ca.pem");
const seen: { connections: number; sni: (string | false | undefined)[]; hosts: string[] } = { connections: 0, sni: [], hosts: [] };
const contexts = Object.fromEntries(["one", "two"].map((n) => [`${n}.probe.example`, tls.createSecureContext({ key: read(`${n}.key`), cert: read(`${n}.pem`) })]));

const server = tls.createServer({ key: read("one.key"), cert: read("one.pem"), SNICallback: (name, done) => done(null, contexts[name]) }, (socket) => {
  seen.connections += 1;
  seen.sni.push(socket.servername);
  let held = "";
  socket.on("error", () => undefined);
  socket.on("data", (data) => {
    held += data.toString("latin1");
    for (let end = held.indexOf("\r\n\r\n"); end >= 0; end = held.indexOf("\r\n\r\n")) {
      const head = held.slice(0, end);
      held = held.slice(end + 4);
      seen.hosts.push(/^host: (.*)$/im.exec(head)?.[1] ?? "none");
      const key = /^sec-websocket-key: (.*)$/im.exec(head)?.[1];
      if (key === undefined) socket.write("HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\nok");
      else {
        const accept = crypto.createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
        socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${accept}\r\n\r\n`);
        socket.write(Buffer.from([0x81, 2, 0x6f, 0x6b]));
      }
    }
  });
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address() as { port: number };

const take = () => {
  const { connections, sni, hosts } = seen;
  const copy = { connections, sni: [...sni], hosts: [...hosts] };
  Object.assign(seen, { connections: 0, sni: [], hosts: [] });
  return copy;
};
const outcome = async (call: () => Promise<unknown>) => {
  try {
    return await call();
  } catch (error) {
    return `${(error as Error).name} ${(error as { code?: string }).code ?? ""} ${(error as Error).message}`.slice(0, 160);
  }
};
const report = (name: string, result: unknown) => console.log(JSON.stringify({ name, result, ...take() }));
const get = (host: string, options: object = {}) => outcome(async () => (await fetch(`https://127.0.0.1:${port}/`, { headers: { host }, ...options } as RequestInit)).text());
const socket = (host: string, options: object = {}) =>
  outcome(
    () =>
      new Promise((resolve, reject) => {
        const made = new WebSocket(`wss://127.0.0.1:${port}/`, { headers: { host }, ...options } as never);
        made.onmessage = ({ data }) => (resolve(`message ${data}`), made.close());
        made.onerror = (event) => reject(Object.assign(new Error((event as ErrorEvent).message), { name: "error event" }));
        setTimeout(() => reject(new Error("nothing after 5 s")), 5000);
      }),
  );

const one = "one.probe.example";
const two = "two.probe.example";
console.log(JSON.stringify({ bun: Bun.version, platform: process.platform, compiled: !process.execPath.includes("bun") }));
report("fetch, no server name", await get(one, { tls: { ca } }));
report("fetch, serverName one", await get(one, { tls: { ca, serverName: one } }));
report("fetch, servername one", await get(one, { tls: { ca, servername: one } }));
report("fetch, serverName of a name the certificate lacks", await get("three.probe.example", { tls: { ca, serverName: "three.probe.example" } }));
report("fetch, no ca", await get(one, { tls: { serverName: one } }));
report("fetch, one then two on the same address", [await get(one, { tls: { ca, serverName: one } }), await get(two, { tls: { ca, serverName: two } }), await get(one, { tls: { ca, serverName: one } })]);
report("fetch, one three times", [await get(one, { tls: { ca, serverName: one } }), await get(one, { tls: { ca, serverName: one } }), await get(one, { tls: { ca, serverName: one } })]);
const shared = { ca, serverName: one };
report("fetch, one three times, same tls object", [await get(one, { tls: shared }), await get(one, { tls: shared }), await get(one, { tls: shared })]);
report("socket, no server name", await socket(one, { tls: { ca } }));
report("socket, serverName one", await socket(one, { tls: { ca, serverName: one } }));
report("socket, servername one", await socket(one, { tls: { ca, servername: one } }));
report("socket, name the certificate lacks", await socket("three.probe.example", { tls: { ca, serverName: "three.probe.example" } }));
report("socket, no ca", await socket(one, { tls: { serverName: one } }));
report("socket, two", await socket(two, { tls: { ca, serverName: two } }));
process.exit(0);
