import dgram from "node:dgram";

const upstream = process.argv.at(-1) ?? "";
const server = dgram.createSocket("udp4");
server.on("message", (question, from) => {
  if (question.includes("silent")) return;
  const asking = dgram.createSocket(upstream.includes(":") ? "udp6" : "udp4");
  const end = setTimeout(() => asking.close(), 8000);
  asking.on("error", () => undefined);
  asking.on("message", (answer) => {
    clearTimeout(end);
    asking.close();
    server.send(answer, from.port, from.address);
  });
  asking.send(question, 53, upstream);
});
server.on("error", (error) => (console.log(`resolver: ${error.message}`), process.exit(1)));
server.bind(53, "127.0.0.1", () => console.log("resolver ready"));
setTimeout(() => process.exit(0), 150_000);
