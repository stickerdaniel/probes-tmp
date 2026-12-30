const file = "apps/engine/src/shell-control.test.ts";
const only = "a supervised engine sends the desktop app the list of accounts in need after its start";
const before = await Bun.$`git show HEAD:${file}`.text();
const after = await Bun.file(`${import.meta.dir}/shell-control.new.ts.txt`).text().then((t) => t.replaceAll("\r\n", "\n"));
const push = "      needs.push(request.params);\n";
const flush = "await child.stdin.flush();\n";
const swap = (text: string, from: string, to: string) => {
  if (text.split(from).length !== 2) throw new Error(`not once: ${from}`);
  return text.replace(from, () => to);
};
const plants = {
  none: (text: string) => text,
  slow: (text: string) => swap(text, push, `${push}      await Bun.sleep(300);\n`),
  killed: (text: string) => swap(text, push, `${push}      await new Promise<void>((go) => { const kill = child.kill.bind(child); child.kill = (signal) => { kill(signal); Bun.sleepSync(50); go(); }; });\n`),
  refusedWrite: (text: string) => swap(text, flush, `${flush}      if ("result" in frame) throw Object.assign(new Error("planted"), { code: "EPIPE" });\n`),
  brokenLoop: (text: string) => swap(text, push, `${push}      throw new Error("planted in the loop");\n`),
};
type Run = { version: "before" | "after"; plant: keyof typeof plants; times: number; all?: true; want?: "green" | RegExp };
const runs: Run[] = [
  { version: "before", plant: "slow", times: 2, all: true },
  { version: "before", plant: "killed", times: 5, want: /EPIPE/ },
  { version: "after", plant: "killed", times: 5, want: "green" },
  { version: "after", plant: "slow", times: 2, all: true, want: "green" },
  { version: "after", plant: "refusedWrite", times: 1, want: /could not write to a running engine/ },
  { version: "after", plant: "brokenLoop", times: 1, want: /planted in the loop/ },
  { version: "after", plant: "none", times: 3, all: true, want: "green" },
];
let wrong = 0;
for (const { version, plant, times, all, want } of runs) {
  await Bun.write(file, plants[plant](version === "before" ? before : after));
  for (let i = 1; i <= times; i++) {
    const start = Date.now();
    const run = Bun.spawnSync([process.execPath, "test", "--timeout", "60000", `./${file}`, ...(all ? [] : ["-t", only])], { stdout: "pipe", stderr: "pipe" });
    const text = `${run.stdout}${run.stderr}`;
    const good = want === undefined || (want === "green" ? run.exitCode === 0 : run.exitCode !== 0 && want.test(text));
    if (!good) wrong++;
    const count = (what: string) => /\d+/.exec(new RegExp(`^\\s*\\d+ ${what}`, "m").exec(text)?.[0] ?? "0")?.[0];
    console.log(`${good ? (want === undefined ? "SEEN " : "AS WANTED") : "WRONG"} ${version} ${plant} ${i}/${times}: exit ${run.exitCode}, ${count("pass")} pass, ${count("fail")} fail, ${count("error")} error, EPIPE ${/EPIPE/.test(text)}, ${Date.now() - start} ms`);
    if (!good || (run.exitCode !== 0 && i === 1)) console.log(text.split("\n").filter((l) => !/^\s*$/.test(l)).slice(-45).join("\n"));
  }
}
await Bun.write(file, after);
process.exit(wrong === 0 ? 0 : 1);
