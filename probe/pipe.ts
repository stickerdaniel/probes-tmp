import fs from "node:fs";
import path from "node:path";
import { type Held, scanner } from "./scan.ts";

const [tree = "", source = "fixture", out = "", rounds = "3"] = process.argv.slice(2);
const harness = await import(path.join(tree, "apps/engine/test/harness.ts"));
const { build, buildLaunchers, executable } = await import(path.join(tree, "apps/engine/build.ts"));
const { stdioIn } = await import(path.join(tree, "apps/engine/test/stdio-arguments.ts"));
const windows = process.platform === "win32";
const here = import.meta.dir;
fs.mkdirSync(out, { recursive: true });

const fixture = async () => {
  const bundle = path.join(harness.scratch("pipe"), "bundle");
  fs.mkdirSync(bundle, { recursive: true });
  await harness.buildEngine(bundle);
  const [command, stdio] = await buildLaunchers(bundle);
  await build(path.join(tree, "apps/engine/test/stand-in-shell.ts"), path.join(bundle, executable("ownmcp-desktop")));
  const stop = async () => {
    for (const kind of ["shells", "started"]) {
      const directory = path.join(bundle, kind);
      for (const record of fs.existsSync(directory) ? fs.readdirSync(directory) : []) {
        fs.rmSync(path.join(directory, record));
        await harness.stopPid(Number(record));
      }
    }
  };
  return { command, stdio, stop, env: harness.isolatedEnvironment() as Record<string, string> };
};

const installed = async () => {
  const place = path.join(process.env["LOCALAPPDATA"] ?? "", "OwnMCP");
  return {
    command: path.join(place, "ownmcp.exe"),
    stdio: path.join(place, "ownmcp-stdio.exe"),
    stop: async () => {
      for (const image of ["ownmcp-desktop.exe", "ownmcp-engine.exe"]) Bun.spawnSync(["taskkill", "/F", "/T", "/IM", image]);
      await Bun.sleep(2_000);
    },
    env: process.env as Record<string, string>,
  };
};

const layout = source === "fixture" ? await fixture() : await installed();
const programs = {
  command: [layout.command, "status", "show"],
  stdio: [layout.stdio, ...stdioIn(layout.env).slice(1)],
};
const callers: Record<string, (command: string[]) => string[]> = windows
  ? {
      direct: (command) => command,
      powershell: ([file, ...rest]) => ["powershell.exe", "-NoProfile", "-Command", `Set-Alias ownmcp "${file}"\nownmcp ${rest.map((word) => `'${word}'`).join(" ")}\nexit $LASTEXITCODE`],
      pwsh: ([file, ...rest]) => ["pwsh.exe", "-NoProfile", "-Command", `Set-Alias ownmcp "${file}"\nownmcp ${rest.map((word) => `'${word}'`).join(" ")}\nexit $LASTEXITCODE`],
      cmd: (command) => ["cmd.exe", "/d", "/c", ...command],
      gitbash: ([file, ...rest]) => ["C:\\Program Files\\Git\\bin\\bash.exe", "-c", `"$0" "$@"; exit $?`, file ?? "", ...rest],
      "extra handle": (command) => [process.execPath, path.join(here, "handing-parent.ts"), ...command],
    }
  : {
      direct: (command) => command,
      sh: (command) => ["/bin/sh", "-c", '"$@"; exit $?', "sh", ...command],
      "extra descriptor": (command) => ["/bin/sh", "-c", 'exec 9>&1; "$@"; exit $?', "sh", ...command],
    };

const results: object[] = [];
const wait = 15_000;
for (const [program, command] of Object.entries(programs)) {
  for (const [caller, through] of Object.entries(callers)) {
    for (let round = 1; round <= Number(rounds); round += 1) {
      await layout.stop();
      const at = Date.now();
      const since = () => Date.now() - at;
      const child = Bun.spawn(through(command), { env: layout.env, cwd: here, stdin: program === "stdio" ? "pipe" : "ignore", stdout: "pipe", stderr: "pipe" });
      if (program === "stdio" && typeof child.stdin === "object") {
        void child.stdin.write(harness.requestLines(["server/discover"], ["tools/call", { name: "ownmcp_status_show", arguments: {} }]));
        void child.stdin.flush();
      }
      const ends: Record<string, number> = {};
      let text = "";
      const reading = Promise.all([(async () => {
        const close = () => { if (program === "stdio" && typeof child.stdin === "object") void child.stdin.end(); };
        const late = setTimeout(close, 20_000);
        for await (const part of child.stdout.pipeThrough(new TextDecoderStream())) { text += part; if (text.includes('"id":2')) close(); }
        clearTimeout(late);
        ends["stdout"] = since();
      })(), child.stderr.text().then(() => void (ends["stderr"] = since()))]);
      let exit: { code: number; ms: number } | undefined;
      void child.exited.then((code) => (exit = { code, ms: since() }));
      const seen = new Map<string, Held & { first: number }>();
      let last: Held[] = [];
      let failed = "";
      try {
        const scan = scanner(child.pid);
        while (exit === undefined && since() < 60_000) {
          last = scan();
          for (const held of last) if (!seen.has(`${held.pid} ${held.handle} ${held.pipe}`)) seen.set(`${held.pid} ${held.handle} ${held.pipe}`, { ...held, first: since() });
          await Bun.sleep(process.platform === "darwin" ? 200 : 15);
        }
        await Promise.race([reading, Bun.sleep(3_000)]);
        last = scan();
      } catch (error) {
        failed = String(error);
        await child.exited;
      }
      await Promise.race([reading, Bun.sleep(Math.max(0, (exit?.ms ?? 0) + wait - since()))]);
      const result = { source, program, caller, round, exit, stdoutEnds: ends["stdout"] ?? "open", stderrEnds: ends["stderr"] ?? "open", answered: text.length, seen: [...seen.values()], holdersAfterExit: last, failed };
      results.push(result);
      console.log(`RESULT ${JSON.stringify({ ...result, seen: undefined, holdersAfterExit: undefined })}`);
      if (round === 1) {
        console.log("  while it ran:");
        for (const held of result.seen) console.log(`    ${held.first} ms  ${held.image} ${held.pid}  ${held.handle}  ${held.role}  inherit=${held.inherit}  -> ${held.pipe}`);
      }
      console.log(`  after the exit: ${last.map((held) => `${held.image} ${held.pid} ${held.handle} ${held.role} inherit=${held.inherit} -> ${held.pipe}`).join("; ") || "nobody"}`);
      await layout.stop();
    }
  }
}
fs.writeFileSync(path.join(out, `pipe-${source}.json`), JSON.stringify(results, null, 2));
process.exit(0);
