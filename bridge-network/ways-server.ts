const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request, listening) => (listening.upgrade(request, { data: undefined }) ? undefined : new Response("ok")), websocket: { message: () => undefined } });
const commands: Record<string, (port: string) => string[]> = JSON.parse(process.argv.at(-1) ?? "{}", (_, value) => (Array.isArray(value) ? (port: string) => value.map((part: string) => part.replace("PORT", port)) : value));
await Promise.all(Object.entries(commands).map(async ([name, command]) => {
  const child = Bun.spawn(command(String(server.port)), { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  child.stdin.write("hello\n"); child.stdin.flush();
  const [out, err, code] = await Promise.all([child.stdout.text(), child.stderr.text(), child.exited]);
  console.log(`## ${name}, exit ${code}\n${out}${err.slice(0, 600)}`);
}));
process.exit(0);
