import fs from "node:fs";
import path from "node:path";
import { givenBy } from "./client-entry.ts";
import { endAll, shown, targets } from "./installed-targets.ts";
import { onFinish, requestLines, row, run, script, until, verdict } from "./harness.ts";

type Fields = { readonly [name: string]: unknown };

const answers = (stdout: string): ReadonlyArray<Fields> => stdout.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));

await script(async () => {
  if (process.env["CI"] !== "true") throw new Error("This check installs the package, so it runs only on a disposable CI runner.");
  const target = await targets[process.platform]?.(path.resolve(process.argv[2] ?? ""));
  if (target === undefined) throw new Error("No package for this system.");
  onFinish(async () => {
    await endAll(target.shell);
    await endAll(target.engine);
    await target.remove();
  });
  const installed = await target.install();
  if (installed.exitCode !== 0) throw new Error(`The install failed: ${shown(installed)}`);
  const cli = async (args: readonly string[], input?: Fields) => {
    const ran = await run([target.command, ...args, ...(input === undefined ? [] : ["--input", "-"]), "--json"], { timeoutMs: 60_000, ...(input === undefined ? {} : { stdin: JSON.stringify(input) }) });
    console.log(`${args.join(" ")}: exit ${ran.exitCode} ${ran.stdout.slice(0, 700)} ${ran.stderr.slice(0, 500)}`);
    return ran;
  };
  const shot = (name: string) => run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", process.env["SHOT"] ?? "", name], { timeoutMs: 60_000 });
  await row("the package has the test site", async () => {
    const { stdout } = await cli(["integration", "list"]);
    return verdict(stdout.includes('"Test site"'), "");
  });
  await row("a person signs in at the test site without a click", async () => {
    const started = await cli(["account", "connect"], { integration: "fixture-site", label: "Ada" });
    const { attempt } = JSON.parse(started.stdout);
    let last = "";
    await until(async () => {
      await Bun.sleep(2_000);
      last = (await cli(["account", "connect"], { form: "follow", attempt })).stdout;
      return last.includes('"connected"') || last.includes('"cancelled"') || last.includes('"error"');
    }, 120_000, "The end of the sign-in");
    await shot("after-the-sign-in");
    return verdict(last.includes('"connected"'), last);
  });
  await row("the file for Claude starts OwnMCP, and a conversation of the test site is readable", async () => {
    const connected = await cli(["client", "connect", "--client", "claude-desktop"]);
    const { launch } = givenBy(connected.stdout);
    const listed = await run(launch, { stdin: requestLines(["server/discover"], ["tools/list"]), timeoutMs: 60_000 });
    const tools = JSON.stringify(answers(listed.stdout).at(-1));
    const names = [...tools.matchAll(/"name":"([^"]+)"/gu)].map((found) => found[1] ?? "");
    console.log(names.join(" "));
    const name = names.find((each) => each.endsWith("list_conversations")) ?? "";
    const read = await run(launch, { stdin: requestLines(["server/discover"], ["tools/call", { name, arguments: {} }]), timeoutMs: 60_000 });
    const reply = JSON.stringify(answers(read.stdout).at(-1));
    return verdict(reply.includes('"title"'), `${name}: ${reply.slice(0, 900)}`);
  });
  const kept = await cli(["account", "list"]);
  await row("the made-up account is in the list", async () => verdict(kept.stdout.includes("Ada"), kept.stdout));
  await target.remove();
  console.log(`left after the removal of the app: ${target.dataRoots.map((folder) => `${folder} ${fs.existsSync(folder)}`).join(", ")}`);
  for (const folder of target.dataRoots) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  await target.install();
  await row("a new installation finds no account after the removal of the data folders", async () => {
    const { stdout } = await cli(["account", "list"]);
    return verdict(JSON.parse(stdout).accounts.length === 0, stdout);
  });
});
