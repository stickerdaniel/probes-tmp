import path from "node:path";
const command = path.join(process.env["LOCALAPPDATA"] ?? "", "OwnMCP", "ownmcp.exe");
const at = performance.now();
for (let attempt = 1; attempt <= 12; attempt += 1) {
  const from = performance.now();
  const ran = Bun.spawnSync([command, "status", "show"]);
  console.log(`FIRST START attempt ${attempt}: exit ${ran.exitCode} after ${Math.round(performance.now() - from)} ms, ${Math.round(performance.now() - at)} ms since the first attempt`);
  if (ran.exitCode === 0) break;
  await Bun.sleep(250);
}
