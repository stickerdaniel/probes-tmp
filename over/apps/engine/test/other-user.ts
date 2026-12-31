import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { Effect } from "effect";
import { socketIn } from "../src/endpoint.ts";
import { listenSocket } from "../src/socket.ts";

process.umask(0);
const root = fs.mkdtempSync("/tmp/other-user-");
fs.chmodSync(root, 0o755);
const code = 'import socket,sys\ns=socket.socket(socket.AF_UNIX)\ntry:\n    s.connect(sys.argv[1]); print("connected")\nexcept OSError as e: print(type(e).__name__)';
const asNobody = (file: string) => {
  const run = spawnSync("sudo", ["-n", "-u", "nobody", "/usr/bin/python3", "-I", "-c", code, file], { encoding: "utf8", cwd: "/" });
  return run.stdout.trim() || `no answer: ${run.stderr.trim()}`;
};
const mode = (file: string) => (fs.lstatSync(file).mode & 0o777).toString(8);
const open = path.join(root, "open.sock");
const control = net.createServer();
await new Promise<void>((resolve) => control.listen(open, resolve));
const seen: Record<string, unknown> = { control: [mode(open), asNobody(open)] };
control.close();
const endpoint = socketIn(path.join(root, "data"));
const chmod = fs.chmodSync;
fs.chmodSync = (file, wanted) => {
  seen["before the chmod"] = [mode(endpoint.directory), mode(String(file)), asNobody(String(file))];
  chmod(file, wanted);
};
const listener = await Effect.runPromise(listenSocket(endpoint, (duplex) => duplex.destroy(), () => undefined));
seen["at the path"] = [mode(endpoint.directory), mode(endpoint.path), asNobody(endpoint.path)];
listener.close();
fs.rmSync(root, { recursive: true, force: true });
console.log(JSON.stringify(seen, undefined, 2));
const passed = JSON.stringify(seen["control"]) === '["777","connected"]' && JSON.stringify(seen["before the chmod"]) === '["700","777","PermissionError"]' && JSON.stringify(seen["at the path"]) === '["700","600","PermissionError"]';
process.exit(passed ? 0 : 1);
