import { spawn } from "node:child_process";
import dgram from "node:dgram";
import dns from "node:dns/promises";
import http from "node:http";
import Module from "node:module";
import net from "node:net";

const [port = "0", mode = "plain", peer = "none", other = "0"] = process.argv.slice(-4);
const address = "127.0.0.1";
const within = <A>(work: Promise<A>) => Promise.race([work, Bun.sleep(4000).then(() => Promise.reject(new Error("nothing after 4 s")))]);
const refuse = () => { throw new Error("replaced"); };
const kept = { log: console.log, connect: net.connect };
if (mode === "replaced") {
  for (const name of ["fetch", "WebSocket", "EventSource"]) Reflect.set(globalThis, name, refuse);
  for (const name of ["fetch", "connect", "udpSocket", "listen", "serve"]) Reflect.set(Bun, name, refuse);
  const loader = Module as unknown as { _resolveFilename: (this: unknown, name: string, ...rest: unknown[]) => string };
  const resolve = loader._resolveFilename;
  loader._resolveFilename = function (name, ...rest) {
    if (/^(?:node:)?(?:net|tls|http|https|http2|dgram|dns)(?:\/|$)/u.test(name)) throw new Error("replaced");
    return resolve.call(this, name, ...rest);
  };
}
const tcp = (connect: typeof net.connect, to = { host: address, port: Number(port) }) => within(new Promise((resolve, reject) => connect(to, () => resolve("open")).on("error", reject)));
const udp = (to: string, at: number, text: Buffer) => within(new Promise((resolve, reject) => {
  const socket = dgram.createSocket("udp4");
  socket.on("error", reject);
  socket.on("message", () => (socket.close(), resolve("answered")));
  socket.send(text, at, to, (error) => void (error && reject(error)));
}));
const question = Buffer.concat([Buffer.from([0, 7, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]), ...["ways", "probe", "example"].map((label) => Buffer.from([label.length, ...Buffer.from(label)])), Buffer.from([0, 0, 1, 0, 1])]);
const worker = (source: string) => within(new Promise((resolve, reject) => {
  const made = new Worker(URL.createObjectURL(new Blob([source])));
  made.onmessage = ({ data }) => (String(data).startsWith("failed ") ? reject(new Error(String(data).slice(7))) : resolve(data));
  made.onerror = (event) => reject(new Error((event as ErrorEvent).message));
}));
const inherited = process.platform === "win32" ? ["cmd.exe", ["/c", `curl.exe -s -m 3 http://${address}:${port}/`]] as const : ["/bin/sh", ["-c", `curl -s -m 3 http://${address}:${port}/`]] as const;
const ways: Record<string, () => Promise<unknown>> = {
  "global fetch": async () => (await fetch(`http://${address}:${port}/`)).text(),
  "global WebSocket": () => within(new Promise((resolve, reject) => { const made = new WebSocket(`ws://${address}:${port}/`); made.onopen = () => resolve("open"); made.onerror = (event) => reject(new Error((event as ErrorEvent).message)); })),
  "Bun.fetch": async () => (await Bun.fetch(`http://${address}:${port}/`)).text(),
  "Bun.connect": async () => { const made = await Bun.connect({ hostname: address, port: Number(port), socket: { data: () => undefined } }); made.end(); return "open"; },
  "import node:net": () => tcp(net.connect),
  "require net": () => tcp((require as NodeRequire)(["n", "et"].join("")).connect),
  "import node:http": () => within(new Promise((resolve, reject) => http.get(`http://${address}:${port}/`, (response) => (response.resume(), resolve(response.statusCode))).on("error", reject))),
  "process.getBuiltinModule": () => tcp((process as unknown as { getBuiltinModule: (name: string) => typeof net }).getBuiltinModule("net").connect),
  "UDP, answered": () => udp(address, Number(port), Buffer.from("probe")),
  "TCP to another port": () => tcp(net.connect, { host: address, port: Number(other) }),
  "name lookup": async () => dns.lookup("ways.probe.example").then(() => "found", (error) => { if (error.code === "ENOTFOUND") return "a server answered ENOTFOUND"; throw error; }),
  "fetch in a new Worker": () => worker(`fetch("http://${address}:${port}/").then((r) => r.text(), (e) => "failed " + e.message).then(postMessage)`),
  ...(peer === "none" ? {} : { "TCP to another machine": () => tcp(net.connect, { host: peer, port: 53 }), "UDP to another machine, answered": () => udp(peer, 53, question) }),
  "another program": () => within(new Promise((resolve, reject) => { const child = spawn(inherited[0], [...inherited[1]]); let said = ""; child.stdout.on("data", (data) => (said += data)); child.on("error", reject); child.on("exit", (code) => (said === "" ? reject(new Error(`exit ${code}`)) : resolve(said))); })),
};
const asked = await within(new Promise<string>((resolve) => process.stdin.once("data", (data) => resolve(String(data).trim())))).catch((error: Error) => error.message);
const results = await Promise.all(Object.entries(ways).map(async ([name, use]) => [name, await Promise.resolve().then(() => within(use())).then((value) => `reached: ${String(value).trim()}`, (error: Error & { code?: string }) => `stopped: ${error.code ?? error.message}`.slice(0, 90))]));
process.stdout.write(`${JSON.stringify({ mode, bun: Bun.version, platform: process.platform, stdin: asked, ways: Object.fromEntries(results) }, null, 1)}\n`);
process.exit(0);
