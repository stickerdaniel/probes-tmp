const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request, listening) => (listening.upgrade(request, { data: undefined }) ? undefined : new Response("no")), websocket: { open: (socket) => void socket.send("first"), message: () => undefined } });
const got = async (wait: number) => {
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/`);
  if (wait > 0) await Bun.sleep(wait);
  const state = socket.readyState;
  return new Promise((resolve) => {
    socket.addEventListener("message", () => resolve({ state, seen: true }));
    setTimeout(() => resolve({ state, seen: false }), 800);
  });
};
console.log(JSON.stringify({ probe: "listener added late, one socket at a time", "0 ms": await got(0), "300 ms": await got(300) }));
process.exit(0);
