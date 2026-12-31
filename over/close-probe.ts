import net from "node:net";
const mib = 1024 * 1024;
const cutAfter = Number(process.argv[2] ?? 1000);
const rounds = 12;
const round = async (reader: "bun" | "curl") => {
  let direct: ReadableStreamDirectController | undefined;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 0, development: false, fetch: () => new Response(new ReadableStream({ type: "direct", pull: async (controller) => { direct = controller; for (let piece = 0; piece < 512; piece += 1) await controller.write(new Uint8Array(65_536).fill(97)); void controller.end(); } })) });
  const seen = { bytes: 0, end: false, closed: false, error: "" };
  let resume = () => {};
  if (reader === "bun") {
    const socket = net.connect({ host: "127.0.0.1", port: server.port ?? 0 });
    socket.on("data", (chunk) => { seen.bytes += chunk.length; if (!resumed) socket.pause(); });
    let resumed = false;
    socket.on("end", () => { seen.end = true; });
    socket.on("error", (error) => { seen.error = error.message; });
    socket.on("close", () => { seen.closed = true; });
    socket.on("connect", () => socket.write("GET / HTTP/1.1\r\nhost: a\r\n\r\n"));
    resume = () => { resumed = true; socket.resume(); };
  } else {
    const child = Bun.spawn(["bash", "-c", 'exec 3<>"/dev/tcp/127.0.0.1/$1"; printf "GET / HTTP/1.1\\r\\nhost: a\\r\\n\\r\\n" >&3; read -r go; cat <&3 | wc -c', "bash", String(server.port)], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    void new Response(child.stdout).text().then((text) => { seen.bytes = Number(text); });
    void child.exited.then(() => { seen.closed = true; });
    resume = () => { child.stdin.write("go\n"); child.stdin.end(); };
  }
  while (direct === undefined) await Bun.sleep(1);
  await Bun.sleep(cutAfter);
  void direct.close(new Error("cut"));
  await Bun.sleep(20);
  resume();
  for (const from = Date.now(); !seen.closed && Date.now() - from < 3000; ) await Bun.sleep(10);
  const pending = server.pendingRequests;
  await server.stop(true);
  await Bun.sleep(200);
  return { ...seen, pending };
};
for (const reader of ["bun", "curl"] as const) {
  const seen = [];
  for (let count = 0; count < rounds; count += 1) seen.push(await round(reader));
  console.log(JSON.stringify({ system: process.platform, bun: Bun.version, reader, cutAfter, closed: seen.filter(({ closed }) => closed).length, rounds, pending: seen.map(({ pending }) => pending), each: seen.map(({ closed, end, error, bytes }) => `${closed ? "close" : "-"} ${end ? "end" : "-"} ${error || "-"} ${bytes}`) }));
}
process.exit(0);
