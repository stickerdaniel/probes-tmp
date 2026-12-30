const seen: string[] = [];
const server = Bun.serve({ port: Number(process.argv.at(-1)), hostname: "127.0.0.1", fetch: (request) => (seen.push(request.url), new Response("through the proxy")) });
const answer = await fetch("http://proxy.probe.invalid/", { signal: AbortSignal.timeout(8000) }).then((response) => response.text(), (error: Error & { code?: string }) => `${error.name} ${error.code}`);
console.log(JSON.stringify({ probe: "fetch beside a proxy of the system", answer, seen }));
await server.stop(true);
process.exit(0);
