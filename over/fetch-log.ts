import { appendFileSync } from "node:fs";
const real = globalThis.fetch;
const ports = new Map<string, number>();
let asked = 0;
globalThis.fetch = Object.assign(async (...args: Parameters<typeof fetch>) => {
  const url = new URL(args[0] instanceof Request ? args[0].url : String(args[0]));
  const before = ports.get(url.port) ?? 0;
  ports.set(url.port, before + 1);
  asked += 1;
  const number = asked;
  const began = performance.now();
  try {
    return await real(...args);
  } catch (cause) {
    const { name, code, message } = cause as { name?: string; code?: string; message?: string };
    if (name !== "AbortError" && url.pathname !== "/post") appendFileSync(process.env.FETCH_LOG ?? "fetch-log.txt", `${name} ${code} ${args[1]?.method} ${url.pathname} request ${number} of the process, ${before} earlier to this port, ${ports.size} ports, after ${Math.round(performance.now() - began)} ms: ${message}\n`);
    throw cause;
  }
}, real);
