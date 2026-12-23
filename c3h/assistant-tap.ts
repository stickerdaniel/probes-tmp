import fs from "node:fs";

const [log = "", command = "", ...args] = process.argv.slice(2);
const child = Bun.spawn([command, ...args], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
const note = (from: string, chunk: Uint8Array) => fs.appendFileSync(log, `${new Date().toISOString()} ${from} ${new TextDecoder().decode(chunk)}\n`);
void (async () => {
  for await (const chunk of child.stderr) note("engine-err", chunk);
})();
void (async () => {
  for await (const chunk of Bun.stdin.stream()) {
    note("assistant", chunk);
    void child.stdin.write(chunk);
    void child.stdin.flush();
  }
  note("assistant-end", new Uint8Array());
  void child.stdin.end();
})();
for await (const chunk of child.stdout) {
  note("engine", chunk);
  fs.writeSync(1, chunk);
}
note(`exit ${await child.exited}`, new Uint8Array());
