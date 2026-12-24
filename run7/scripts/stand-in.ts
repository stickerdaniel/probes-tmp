const [, , ...args] = process.argv;
if (!args.includes("--supervised")) process.exit(64);
const sid = Bun.spawnSync(["C:\\Windows\\System32\\whoami.exe", "/user", "/fo", "csv", "/nh"]).stdout.toString().trim().split(",").at(-1)?.replaceAll('"', "");
console.log(`ready \\\\.\\pipe\\dev.ownmcp.desktop-${sid}`);
for await (const line of console) if (line === "ping") console.log("pong");
