import fs from "node:fs";
import path from "node:path";
import { inFront, lockTimeout, mouse, user } from "./win.ts";

const rounds = Number(process.argv[2] ?? 20);
const out = path.join(import.meta.dir, "out");
fs.mkdirSync(out, { recursive: true });

const run = (...args: ReadonlyArray<string>) => {
  const child = Bun.spawn([process.execPath, ...args], { cwd: import.meta.dir, stdin: "pipe", stdout: "pipe", stderr: "inherit" });
  const reader = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  const next = async () => {
    while (!rest.includes("\n")) {
      const { value, done } = await reader.read();
      if (done) throw new Error(`${args[0]} ended.`);
      rest += value;
    }
    const line = rest.slice(0, rest.indexOf("\n"));
    rest = rest.slice(line.length + 1);
    return JSON.parse(line);
  };
  const tell = async (line: string) => {
    child.stdin.write(`${line}\n`);
    await child.stdin.flush();
  };
  return { child, next, tell };
};

const cases = [
  { name: "no right given", kind: "plain", delay: 10, given: false },
  { name: "without user32", kind: "plain", delay: 10, given: true },
  { name: "with user32", kind: "user32", delay: 10, given: true },
  { name: "without user32", kind: "plain", delay: 500, given: true },
  { name: "with user32", kind: "user32", delay: 500, given: true },
  { name: "without user32", kind: "plain", delay: 2000, given: true },
  { name: "with user32", kind: "user32", delay: 2000, given: true },
  { name: "user32 loaded 200 ms after the right", kind: "late", delay: 500, given: true },
  { name: "right for every process", kind: "plain", delay: 10, given: true, any: true },
];

const giver = run("giver.ts");
await giver.next();
const third = run("other.ts", "450", "0", "400", "400", "1");
await third.next();
const rows: Array<Record<string, unknown>> = [{ lockTimeout: lockTimeout() }];
await Bun.sleep(500);

for (let round = 1; round <= rounds; round += 1)
  for (const { name, kind, delay, given, any } of cases) {
    const receiver = run("receiver.ts", kind, "200");
    const started = await receiver.next();
    let clicks = 0;
    while (inFront().pid !== giver.child.pid && clicks < 20) {
      clicks += 1;
      user.SetCursorPos(200, 200);
      await Bun.sleep(30);
      mouse(0x0002);
      mouse(0x0004);
      await Bun.sleep(100);
    }
    user.SetCursorPos(200, 200);
    mouse(0x0002);
    mouse(0x0004);
    await Bun.sleep(100);
    const front = inFront().pid === giver.child.pid;
    const at = Date.now() + 60;
    await third.tell(`ask 0 ${at + delay}`);
    if (kind === "late") await receiver.tell(String(at));
    await giver.tell(`${given ? (any === true ? 0xffffffff : receiver.child.pid) : 0} ${at}`);
    const gave = await giver.next();
    const late = kind === "late" ? await receiver.next() : undefined;
    const asked = await third.next();
    rows.push({ name, delay, round, giverInFront: front, user32: started.user32, lateUser32: late === undefined ? undefined : { user32: late.user32, after: late.at - gave.at }, gave, asked: { ...asked, after: asked.at - gave.at }, thirdInFront: asked.front === third.child.pid });
    receiver.child.kill();
    await receiver.child.exited;
  }

fs.writeFileSync(path.join(out, "right.json"), JSON.stringify(rows, null, 1));
const table = cases.map(({ name, delay }) => {
  const held: ReadonlyArray<Record<string, any>> = rows.filter((row) => row.name === name && row.delay === delay);
  const count = (holds: (row: Record<string, any>) => boolean) => `${held.filter(holds).length} of ${held.length}`;
  return `| ${name} | ${delay} ms | ${count((row) => row.giverInFront)} | ${count((row) => row.user32)} | ${count((row) => row.gave.allowed === 1)} | ${count((row) => row.asked.answered === 1)} | ${count((row) => row.thirdInFront)} |`;
});
const text = ["| Receiver | Third process asks once after | Giver in front | user32 loaded | Right accepted | Windows said yes | Third process in front |", "| --- | --- | --- | --- | --- | --- | --- |", ...table].join("\n");
console.log(text);
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY ?? path.join(out, "summary.md"), `${text}\n`);
giver.child.kill();
third.child.kill();
process.exit(0);
