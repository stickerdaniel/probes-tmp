import fs from "node:fs";
import net from "node:net";
import crypto from "node:crypto";
import tls from "node:tls";
const dir = process.argv.at(-1) ?? "";
const read = (name: string) => fs.readFileSync(`${dir}/${name}`, "utf8");
const ca = read("ca.pem");
const target = Bun.serve({ port: 0, hostname: "127.0.0.1", tls: { key: read("one.key"), cert: read("one.pem") }, fetch: (request, listening) => (listening.upgrade(request, { data: undefined }) ? undefined : new Response(`host ${request.headers.get("host")}`)), websocket: { open: (socket) => void socket.send("hello"), message: () => undefined } });
const asked: string[] = [];
const splice = (socket: net.Socket) => socket.once("data", (head) => {
  asked.push(head.toString("latin1").split("\r\n")[0] ?? "");
  const out = net.connect(Number(target.port), "127.0.0.1", () => { socket.write("HTTP/1.1 200 OK\r\n\r\n"); socket.pipe(out).pipe(socket); });
  for (const each of [socket, out]) each.on("error", () => undefined);
});
const proxy = net.createServer(splice);
await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
const through = `http://127.0.0.1:${(proxy.address() as net.AddressInfo).port}`;
const outcome = (work: Promise<unknown>) => Promise.race([work, Bun.sleep(4000).then(() => "nothing after 4 s")]).catch((error: Error) => `${error.name} ${error.message}`.slice(0, 120));
const socket = (options: object) => new Promise((resolve, reject) => { const made = new WebSocket("wss://one.probe.example/", { tls: { ca }, ...options } as never); made.onmessage = ({ data }) => resolve(data); made.onerror = (event) => reject(new Error((event as ErrorEvent).message)); });
console.log(JSON.stringify({ probe: "through a CONNECT proxy by name", fetch: await outcome(fetch("https://one.probe.example/", { proxy: through, tls: { ca } } as RequestInit).then((r) => r.text())), socket: await outcome(socket({ proxy: through })), asked }));
if (process.platform !== "win32") {
  const file = `${dir}/target.sock`;
  Bun.serve({ unix: file, tls: { key: read("one.key"), cert: read("one.pem") }, fetch: () => new Response("over a unix socket") });
  console.log(JSON.stringify({ probe: "https over a unix socket", fetch: await outcome(fetch("https://one.probe.example/", { unix: file, tls: { ca } } as RequestInit).then((r) => r.text())) }));
}
process.exit(0);
