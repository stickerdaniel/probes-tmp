import net from "node:net";
const offered = async (call: (port: number) => unknown) => {
  const { promise, resolve } = Promise.withResolvers<Buffer>();
  const server = net.createServer((socket) => socket.once("data", (data) => (resolve(data), socket.destroy())).on("error", () => undefined)).listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  Promise.resolve(call((server.address() as { port: number }).port)).catch(() => undefined);
  const hello = await promise;
  server.close();
  return { h2: hello.includes("\x02h2"), http11: hello.includes("\x08http/1.1"), name: hello.includes("one.probe.example") };
};
const tls = { serverName: "one.probe.example" };
console.log(JSON.stringify({ probe: "ALPN of the first bytes", fetch: await offered((port) => fetch(`https://127.0.0.1:${port}/`, { tls } as RequestInit)), socket: await offered((port) => { new WebSocket(`wss://127.0.0.1:${port}/`, { tls } as never).onerror = () => undefined; }) }));
process.exit(0);
