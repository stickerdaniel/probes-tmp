import fs from "node:fs";
import path from "node:path";
import { Effect } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { buildLaunchers } from "../build.ts";
import { scriptedModel } from "./assistant-model.ts";
import { givenBy, launchIn } from "./client-entry.ts";
import { privateOnWindows } from "./configurator-fixture.ts";
import { buildEngine, type Environment, isolatedEnvironment, onFinish, row, run, scratch, script, verdict, within } from "./harness.ts";

const wanted = { server: "ownmcp", tool: "get_conversation", input: { account: "a", id: "c-1" }, answer: /Pat and [A-Z][a-z]+/u };

const question = "Read the conversation c-1 of the account a.";

const [claude = "", codex = "", grok = ""] = process.argv.slice(2);

const modelIn = (file: string, origin: string) =>
  fs.appendFileSync(file, `\n[models]\ndefault = "scripted"\nsession_summary = "scripted"\n\n[model.scripted]\nmodel = "scripted"\nbase_url = "${origin}/v1"\nenv_key = "SCRIPTED_KEY"\napi_backend = "chat_completions"\ncontext_window = 200000\n`);

await script(async () => {
  const work = scratch("assistants");
  privateOnWindows(work);
  const bin = path.join(work, "Own MCP", "bin");
  fs.mkdirSync(bin, { recursive: true });
  const engine = await buildEngine(bin);
  const [ownmcp = ""] = await buildLaunchers(bin);
  const homes = { CLAUDE_CONFIG_DIR: path.join(work, "claude home"), CODEX_HOME: path.join(work, "codex home"), GROK_HOME: path.join(work, "grok home") };
  for (const home of Object.values(homes)) fs.mkdirSync(home);
  const project = path.join(work, "project");
  fs.mkdirSync(project);
  const env: Environment = { ...isolatedEnvironment(), ...homes };
  const model = scriptedModel(wanted);
  onFinish(async () => model.stop());
  const asked: Environment = { ...env, SCRIPTED_KEY: "scripted", ANTHROPIC_BASE_URL: model.origin, ANTHROPIC_API_KEY: "scripted", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", DISABLE_AUTOUPDATER: "1", GROK_DISABLE_AUTOUPDATER: "1" };
  const provider = `model_providers.scripted={name="scripted",base_url="${model.origin}/v1",env_key="SCRIPTED_KEY",wire_api="responses"}`;
  const assistants = [
    { id: "claude-code", program: claude, asking: ["-p", question, "--allowedTools", `mcp__ownmcp__${wanted.tool}`, "--output-format", "json"], prepare: () => undefined },
    { id: "codex-cli", program: codex, asking: ["exec", "--json", "-c", 'approval_policy="never"', "--skip-git-repo-check", "-c", provider, "-c", 'model_provider="scripted"', "-c", 'model="scripted"', question], prepare: () => undefined },
    { id: "grok-terminal", program: grok, asking: ["--no-auto-update", "-p", question, "-m", "scripted", "--always-approve", "--output-format", "json"], prepare: () => modelIn(path.join(homes.GROK_HOME, "config.toml"), model.origin) },
  ];

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const site = yield* FixtureSite;
        const reads = async () => (await Effect.runPromise(site.count("conversation"))).requests;
        yield* Effect.promise(async () => {
          const daemon = Bun.spawn([engine, path.join(import.meta.dir, "assistant-daemon.ts")], { env: { ...env, BUN_BE_BUN: "1" }, stdin: "pipe", stdout: "pipe", stderr: "inherit" });
          const lines = daemon.stdout.pipeThrough(new TextDecoderStream()).getReader();
          const started = await within(lines.read(), 60_000, "The start of the engine");
          console.log(`engine: ${started.value?.trim()}`);
          for (const { id, program, asking, prepare } of assistants) {
            if (program === "") continue;
            const cli = (...args: ReadonlyArray<string>) => run([ownmcp, ...args, "--json"], { env, cwd: project, timeoutMs: 60_000 });
            await row(`a fresh ${id} takes the step of client connect and its first read reaches the account a once`, async () => {
              const version = await run([program, "--version"], { env: asked, timeoutMs: 60_000 });
              const connected = await cli("client", "connect", "--client", id);
              const { add } = connected.exitCode === 0 ? givenBy(connected.stdout) : { add: [] };
              const state = connected.stdout.trim();
              const added = add.length === 0 ? undefined : await run([program, ...add.slice(1)], { env: asked, cwd: project, timeoutMs: 60_000 });
              prepare();
              const before = await reads();
              const answered = await run([program, ...asking], { env: asked, cwd: project, timeoutMs: 60_000 });
              const count = (await reads()) - before;
              const seen = { version: version.stdout.trim(), count, exit: answered.exitCode, ada: answered.stdout.includes("The site says Pat and Ada."), steps: model.asked().map(({ step }) => step) };
              const passed = count === 1 && seen.ada && answered.exitCode === 0;
              return verdict(passed, passed ? JSON.stringify(seen) : JSON.stringify({ ...seen, state, connected: connected.stderr, added: added && { exit: added.exitCode, out: added.stdout, err: added.stderr }, out: answered.stdout.slice(-3_000), err: answered.stderr.slice(-3_000) }));
            });
            await row(`an already configured ${id} keeps its entry and reads the account a again`, async () => {
              const again = await cli("client", "connect", "--client", id);
              const before = await reads();
              const answered = await run([program, ...asking], { env: asked, cwd: project, timeoutMs: 60_000 });
              const seen = { state: again.stdout.trim().slice(0, 300), count: (await reads()) - before, exit: answered.exitCode, ada: answered.stdout.includes("The site says Pat and Ada."), steps: model.asked().map(({ step }) => step) };
              return verdict(seen.ada && answered.exitCode === 0 && seen.count <= 1, JSON.stringify(seen));
            });
          }
          if (grok !== "") {
            const config = path.join(homes.GROK_HOME, "config.toml");
            const wire = path.join(work, "wire.log");
            console.log(`GROK config ${fs.readFileSync(config, "utf8")}`);
            const [command = "", ...args] = launchIn(fs.readFileSync(config, "utf8"));
            fs.writeFileSync(config, `[mcp_servers.ownmcp]\ncommand = ${JSON.stringify(process.execPath)}\nargs = ${JSON.stringify([path.join(import.meta.dir, "assistant-tap.ts"), wire, command, ...args])}\n`);
            modelIn(config, model.origin);
            const doctor = await run([grok, "mcp", "doctor"], { env: asked, cwd: project, timeoutMs: 60_000 });
            console.log(`GROK doctor ${doctor.exitCode} ${doctor.stdout} ${doctor.stderr}`);
            fs.appendFileSync(wire, "\n===== read\n");
            await run([grok, "--no-auto-update", "-p", question, "-m", "scripted", "--always-approve", "--output-format", "json"], { env: asked, cwd: project, timeoutMs: 60_000 });
            model.asked();
            console.log(`GROK wire ${fs.existsSync(wire) ? fs.readFileSync(wire, "utf8") : "none"}`);
            for (const file of fs.readdirSync(homes.GROK_HOME, { recursive: true, encoding: "utf8" }).filter((name) => /log/iu.test(name))) {
              const full = path.join(homes.GROK_HOME, file);
              if (fs.statSync(full).isFile()) for (const line of fs.readFileSync(full, "utf8").split("\n").filter((entry) => /mcp|discover/iu.test(entry)).slice(-40)) console.log(`GROK ${file} ${line.slice(0, 1_500)}`);
            }
          }
          console.log((await run([ownmcp, "client", "list", "--json"], { env, cwd: project })).stdout.trim());
          void daemon.stdin.end();
          for (let read = await lines.read(); !read.done; read = await lines.read()) console.log(`engine: ${read.value.trim()}`);
          await daemon.exited;
        });
      }),
    ).pipe(Effect.provide(layerWith({ ports: fixedPorts }))),
  );
});
