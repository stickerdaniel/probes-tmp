import { decodeDocument, entryText } from "../repo/apps/engine/src/clients/document.ts";
import { definition } from "../repo/apps/engine/test/configurator-fixture.ts";

const client = definition("claude-code");
for (const megabytes of [1, 5, 20]) {
  const projects = Object.fromEntries(Array.from({ length: megabytes * 1000 }, (_, at) => [`/home/ada/project-${at}`, { history: [{ display: "x".repeat(900) }], trusted: true }]));
  const text = JSON.stringify({ projects, ...JSON.parse(entryText(client.format, { command: "/opt/ownmcp-stdio", args: [] })) }, null, 2);
  const times = Array.from({ length: 5 }, () => {
    const started = performance.now();
    decodeDocument(client.format, text);
    return performance.now() - started;
  });
  console.log(`SIZE ${(text.length / 1e6).toFixed(1)} MB: ${times.map((time) => time.toFixed(0)).join(", ")} ms`);
}
process.exit(0);
