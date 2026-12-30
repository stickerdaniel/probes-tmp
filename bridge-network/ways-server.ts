const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request, listening) => (listening.upgrade(request, { data: undefined }) ? undefined : new Response("ok")), websocket: { message: () => undefined } });
const other = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("other") });
await Bun.udpSocket({ port: Number(server.port), hostname: "127.0.0.1", socket: { data: (socket, data, port, from) => void socket.send(data, port, from) } });
const commands: Record<string, (port: string) => string[]> = JSON.parse(process.argv.at(-1) ?? "{}", (_, value) => (Array.isArray(value) ? (port: string) => value.map((part: string) => part.replace("PORT", port).replace("OTHER", String(other.port))) : value));
await Promise.all(Object.entries(commands).map(async ([name, command]) => {
  const child = Bun.spawn(command(String(server.port)), { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  try { child.stdin.write("hello\n"); child.stdin.flush(); } catch (error) { console.log(`${name}: ended before it read, ${String(error).slice(0, 80)}`); }
  const [out, err, code] = await Promise.all([child.stdout.text(), child.stderr.text(), child.exited]);
  console.log(`## ${name}, exit ${code}\n${out}${err.slice(0, 600)}`);
}));
process.exit(0);
