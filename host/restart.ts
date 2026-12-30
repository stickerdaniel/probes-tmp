const [engine = "", times = "20"] = Bun.argv.slice(2);
const cpu: number[] = [];
const memory: number[] = [];
for (let i = 0; i < Number(times); i += 1) {
  const child = Bun.spawn([engine, "native-host", `chrome-extension://${"abcdefghijklmnop".repeat(2)}/`], { stdin: "pipe", stdout: "ignore", stderr: "ignore" });
  await Bun.sleep(1500);
  child.stdin.end();
  await child.exited;
  const used = child.resourceUsage();
  cpu.push(Number(used?.cpuTime.total ?? 0) / 1000);
  memory.push(Number(used?.maxRSS ?? 0));
}
const middle = (all: number[]) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
console.log(`RESTART times ${times} cpu ms median ${middle(cpu).toFixed(0)} max ${Math.max(...cpu).toFixed(0)}, 24 starts in 10 min ${(middle(cpu) * 24).toFixed(0)} ms, largest memory as reported ${middle(memory)}`);
