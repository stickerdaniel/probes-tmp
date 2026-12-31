import net from "node:net";
const rounds = 10;
type Server = { readonly port: number; readonly started: Promise<void>; readonly cut: () => void; readonly stop: () => Promise<void> };
const bunServer = async (): Promise<Server> => {
  const started = Promise.withResolvers<void>();
  let direct: ReadableStreamDirectController | undefined;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 0, development: false, fetch: () => new Response(new ReadableStream({ type: "direct", pull: async (controller) => { direct = controller; started.resolve(); for (let piece = 0; piece < 512; piece += 1) await controller.write(new Uint8Array(65_536).fill(97)); void controller.end(); } })) });
  return { port: server.port ?? 0, started: started.promise, cut: () => void direct?.close(new Error("cut")), stop: () => server.stop(true) };
};
const python = `
import socket,struct,sys,threading
s=socket.socket(); s.bind(("127.0.0.1",0)); s.listen(1); print(s.getsockname()[1],flush=True)
c,_=s.accept(); c.recv(1000); c.setblocking(False)
sent=0
def fill():
    global sent
    try:
        while True: sent+=c.send(b"a"*65536)
    except BlockingIOError: pass
fill(); print("started",flush=True)
sys.stdin.readline()
c.setsockopt(socket.SOL_SOCKET,socket.SO_LINGER,struct.pack("ii",1,0)); c.close(); s.close(); print("cut",sent,flush=True)
sys.stdin.readline()
`;
const pythonServer = async (): Promise<Server> => {
  const child = Bun.spawn(["python3", "-c", python], { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
  const lines = child.stdout.getReader();
  let text = "";
  const line = async (test: (all: string) => boolean) => { while (!test(text)) text += new TextDecoder().decode((await lines.read()).value); };
  await line((all) => all.includes("\n"));
  const port = Number(text.split("\n")[0]);
  return { port, started: line((all) => all.includes("started")), cut: () => { child.stdin.write("cut\n"); void child.stdin.flush(); }, stop: async () => { child.kill(); await child.exited; } };
};
const states = async (port: number) => (await new Response(Bun.spawn(["netstat", "-an"], { stdout: "pipe" }).stdout).text()).split("\n").filter((line) => line.includes(`127.0.0.1.${port} `) || line.includes(`127.0.0.1:${port} `)).map((line) => line.trim().split(/\s+/).join(" "));
const closing = async (seen: { closed: boolean }, limit: number) => { const from = Date.now(); while (!seen.closed && Date.now() - from < limit) await Bun.sleep(5); return seen.closed ? Date.now() - from : -1; };
const round = async (name: string, wait: number) => {
  const server = await (name === "bun" ? bunServer() : pythonServer());
  const seen = { bytes: 0, closed: false, error: "" };
  let isReading = false;
  const socket = net.connect({ host: "127.0.0.1", port: server.port });
  socket.on("data", (chunk) => { seen.bytes += chunk.length; if (!isReading) socket.pause(); });
  socket.on("error", (error) => { seen.error = error.message; });
  socket.on("close", () => { seen.closed = true; });
  socket.on("connect", () => socket.write("GET / HTTP/1.1\r\nhost: a\r\n\r\n"));
  await server.started;
  await Bun.sleep(wait);
  const before = seen.bytes;
  server.cut();
  await Bun.sleep(20);
  isReading = true;
  socket.resume();
  const alone = await closing(seen, 2000);
  const open = seen.closed ? [] : await states(server.port);
  const bytes = seen.bytes;
  if (!seen.closed) socket.write(" ");
  const nudged = alone >= 0 ? 0 : await closing(seen, 2000);
  await server.stop();
  socket.destroy();
  return { alone, nudged, before, bytes, open, error: seen.error };
};
for (const name of ["bun", "python"]) for (const wait of [0, 100, 1000]) {
  const all = [];
  for (let count = 0; count < rounds; count += 1) all.push(await round(name, wait));
  console.log("RESULT", JSON.stringify({ system: process.platform, name, wait, alone: all.filter(({ alone }) => alone >= 0).length, nudged: all.filter(({ alone, nudged }) => alone < 0 && nudged >= 0).length, never: all.filter(({ nudged }) => nudged < 0).length, rounds }));
  for (const { alone, ...rest } of all) if (alone < 0) console.log("LOST", JSON.stringify(rest));
}
process.exit(0);
