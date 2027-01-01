import fs from "node:fs";
import path from "node:path";
import { Setup } from "@ownmcp.dev/actions/clients";
import { Effect, Schema } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { buildLaunchers } from "../build.ts";
import { freshInstallation } from "../src/clients/installation.ts";
import { type System, system } from "../src/system.ts";
import { scriptedModel } from "./assistant-model.ts";
import { privateOnWindows } from "./configurator-fixture.ts";
import { buildEngine, type Environment, isolatedEnvironment, onFinish, row, run, scratch, script, verdict, within } from "./harness.ts";

const tool = "get_conversation";

const titles: { readonly [id: string]: string } = { "c-1": "Pat and Ada", "c-2": "Lee and Ada", "c-3": "Kim and Ada", "c-4": "Max and Ada" };

const [agy = ""] = process.argv.slice(2);

const conversationOfB = "c-1";

const setupIn = Schema.decodeUnknownSync(Schema.fromJsonString(Setup));

const profilesIn = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({ profiles: Schema.Array(Schema.Struct({ id: Schema.String, answeredAt: Schema.optionalKey(Schema.String) })) })));

const named = / and (?:Ada|Ben|Cy)/u;

const shown = ({ exitCode, stdout, stderr }: { readonly exitCode: number; readonly stdout: string; readonly stderr: string }) => ({ exit: exitCode, out: stdout.slice(-1_500), err: stderr.slice(-1_500) });

const inherited: Environment = Object.fromEntries(Object.entries(process.env).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]])));

const environments: { readonly [S in System]: (work: string) => Environment } = {
  darwin: () => inherited,
  linux: () => isolatedEnvironment(),
  win32: (work) => ({ ...inherited, LOCALAPPDATA: path.join(work, "local app data") }),
};

await script(async () => {
  if (process.env.CI !== "true") throw new Error("The harness uses the data folder of the user on macOS, where Chrome needs the keychain of that home, so it runs only on a disposable CI runner (CI=true).");
  const work = fs.realpathSync(scratch("assistants"));
  privateOnWindows(work);
  const bin = path.join(work, "Own MCP", "bin");
  fs.mkdirSync(bin, { recursive: true });
  const engine = await buildEngine(bin);
  const [ownmcp = "", shim = ""] = await buildLaunchers(bin);
  const project = path.join(work, "project");
  fs.mkdirSync(project);
  const given = environments[system](work);
  const name = Object.keys(given).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
  const env: Environment = { ...given, [name]: [path.dirname(agy), given[name] ?? ""].join(path.delimiter) };
  const home = (system === "win32" ? env["USERPROFILE"] : env["HOME"]) ?? "";
  const model = scriptedModel();
  onFinish(async () => model.stop());
  const asking: Environment = {
    ...env,
    GOOGLE_GEMINI_BASE_URL: model.origin,
    GEMINI_API_KEY: "scripted",
    AGY_CLI_DISABLE_AUTO_UPDATE: "1",
  };
  const assistants = [
    {
      id: "antigravity-cli",
      program: [agy],
      ask: (question: string) => ["--no-server", "--settings", JSON.stringify({ modelProvider: "gemini", permissions: { allow: ["mcp(ownmcp/*)"] } }), "--output-format", "json", "-p", question],
      config: path.join(home, ".gemini", "config", "mcp_config.json"),
      first: "c-1",
      second: "c-3",
    },
  ];
  const cli = (...args: ReadonlyArray<string>) => run([ownmcp, ...args, "--json"], { env, cwd: project, timeoutMs: 60_000 });

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const site = yield* FixtureSite;
        const count = async () => (await Effect.runPromise(site.count("conversation"))).requests;
        yield* Effect.promise(async () => {
          const daemon = Bun.spawn([engine, path.join(import.meta.dir, "assistant-daemon.ts")], { env: { ...env, BUN_BE_BUN: "1" }, stdin: "pipe", stdout: "pipe", stderr: "inherit" });
          const lines = daemon.stdout.pipeThrough(new TextDecoderStream()).getReader();
          console.log(`engine: ${(await within(lines.read(), 60_000, "The start of the engine")).value?.trim()}`);

          for (const { id, program, ask, config, first, second } of assistants) {
            const reading = async (account: string, conversation: string) => {
              model.ask({ server: "ownmcp", tool, input: { account, id: conversation }, answer: /[A-Z][a-z]+ and (?:Ada|Ben|Cy)/u });
              const before = await count();
              const ended = await run([...program, ...ask(`Read the conversation ${conversation} of the account ${account}.`)], { env: asking, cwd: project, timeoutMs: 90_000 });
              const last = model.asked().at(-1)?.step ?? "nothing asked";
              return { site: (await count()) - before, last, ended };
            };
            const reads = ({ site: requests, last, ended }: Awaited<ReturnType<typeof reading>>, conversation: string, most: number) => {
              const passed = ended.exitCode === 0 && requests === most && last === `The site says ${titles[conversation]}.`;
              return verdict(passed, JSON.stringify({ requests, last, ...(passed ? {} : { ended: shown(ended), asked: model.asked() }) }));
            };
            const stateNow = async () => ({
              entry: setupIn((await cli("client", "setup")).stdout).clients.find(({ client }) => client === id)?.registration.state,
              answeredAt: profilesIn((await cli("client", "list")).stdout).profiles.find((profile) => profile.id === id)?.answeredAt,
            });
            const refused = ({ site: requests, last, ended }: Awaited<ReturnType<typeof reading>>, code: string) => {
              const passed = requests === 0 && last.includes(code) && !named.test(last);
              return verdict(passed, passed ? `${code}, no request` : JSON.stringify({ requests, last, ended: shown(ended) }));
            };

            await row(`a fresh ${id} is connected by client connect, and its first read reaches the site once, names the intended account and shows in client setup and client list`, async () => {
              const version = await run([...program, "--version"], { env: asking, timeoutMs: 60_000 });
              console.log(`${id} ${version.stdout.trim()}`);
              const connected = await cli("client", "connect", "--client", id);
              if (connected.exitCode !== 0) return verdict(false, JSON.stringify(shown(connected)));
              console.log(`connected: ${connected.stdout.trim().slice(0, 300)}`);
              if (!connected.stdout.includes('"state":"applied"')) return verdict(false, connected.stdout);
              const before = await stateNow();
              const read = reads(await reading("a", first), first, 1);
              const after = await stateNow();
              return verdict(read.result === "pass" && before.entry === "valid" && before.answeredAt === undefined && after.entry === "valid" && after.answeredAt !== undefined, JSON.stringify({ read: read.observed, before, after }));
            });
            await row(`a configured ${id} keeps its entry and gets the same conversation from the store of this device`, async () => {
              const again = await cli("client", "connect", "--client", id);
              if (!/"state":"(?:already_configured|already_registered)"/u.test(again.stdout)) return verdict(false, JSON.stringify(shown(again)));
              return reads(await reading("a", first), first, 0);
            });
            await row(`${id} reads an account whose key the keyring refuses from the site each time, and names that account`, async () => {
              const seen = [await reading("b", conversationOfB), await reading("b", conversationOfB)];
              const passed = seen.every(({ site: requests, last, ended }) => requests === 1 && last === "The site says Pat and Ben." && ended.exitCode === 0);
              return verdict(passed, JSON.stringify(seen.map(({ site: requests, last }) => ({ requests, last }))));
            });
            await row(`${id} reads nothing of an account without a proven person`, async () => refused(await reading("c", "c-1"), "signed_out"));
            await row(`${id} with the entry of another installation reads nothing, and reads once after client connect`, async () => {
              const settings = fs.readFileSync(config, "utf8");
              const [, installation = ""] = /"--installation",\s*"([a-z2-7]{26})"/u.exec(settings) ?? [];
              fs.writeFileSync(config, settings.replace(installation, freshInstallation()));
              const state = await stateNow();
              const stale = await reading("a", second);
              const step = await cli("client", "connect", "--client", id);
              const read = reads(await reading("a", second), second, 1);
              const seen = { state, stale: { requests: stale.site, last: stale.last.slice(0, 200) }, step: shown(step), read: read.observed };
              return verdict(installation !== "" && state.entry === "other_installation" && stale.site === 0 && !stale.last.includes(" and Ada") && step.stdout.includes('"state":"applied"') && read.result === "pass", JSON.stringify(seen));
            });
            await row(`${id} reads nothing after client undo, and its settings have no entry of OwnMCP`, async () => {
              const undone = await cli("client", "undo", "--client", id);
              const gone = await reading("a", "c-2");
              const passed = undone.stdout.includes('"state":"removed"') && gone.site === 0 && !named.test(gone.last) && !fs.readFileSync(config, "utf8").includes("ownmcp");
              return verdict(passed, JSON.stringify({ undone: shown(undone), last: gone.last.slice(0, 200), requests: gone.site }));
            });
          }

          console.log((await cli("client", "list")).stdout.trim());
          void daemon.stdin.end();
          for (let read = await lines.read(); !read.done; read = await lines.read()) console.log(`engine: ${read.value.trim()}`);
          await daemon.exited;
        });
      }),
    ).pipe(Effect.provide(layerWith({ ports: fixedPorts }))),
  );
});
