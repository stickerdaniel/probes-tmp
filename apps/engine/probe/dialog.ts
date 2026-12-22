import { cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, closeSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Effect } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";
import { accountLayout } from "../../../packages/browser/profile.ts";
import { onScreen } from "../../../packages/browser/test/on-screen.ts";
import type { SignIn } from "../src/lease.ts";
import { chromeEnrolment, enrolled, errorClassOf, grantOver, mcpAt, platformAt, runDaemon, seedAccounts, sourceWith, testEndpoint, watching } from "../test/platform-engine.ts";

const mac = process.platform === "darwin";
const out = path.resolve("out", `dialog-${process.argv[2] ?? "plain"}`);
mkdirSync(out, { recursive: true });
const temporary = () => mkdtempSync(path.join(process.platform === "win32" ? tmpdir() : "/tmp", "dialog-"));
const within = <A>(work: Promise<A>, ms: number) => Promise.race([work, Bun.sleep(ms).then(() => undefined)]);
const ran = async (...command: Array<string>) => {
  const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
  const stop = setTimeout(() => child.kill(), 10_000);
  const [text, error] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  clearTimeout(stop);
  return `${text}${error}`.trim();
};

const captured = async (pid: number, name: string) => {
  if (!mac) return {};
  const to = (kind: string) => path.join(out, `${name}-${kind}`);
  const script = `tell application "System Events" to tell (first process whose unix id is ${pid}) to get {subrole, value of static texts, name of buttons} of windows`;
  const [, windows, alert] = await Promise.all([ran("screencapture", "-x", to("screen.png")), ran("/tmp/signin-windows"), ran("osascript", "-e", script), ran("sudo", "sample", String(pid), "1", "-file", to("sample.txt"))]);
  const stack = existsSync(to("sample.txt")) ? readFileSync(to("sample.txt"), "utf8") : "";
  return { alert, shown: windows.split("\n").filter((line) => line.startsWith(`pid=${pid} `) && line.includes("onscreen=1")), modal: stack.includes("-[NSAlert runModal]") };
};

const engine = async (root: string, signIn: SignIn, name: string) => {
  const watch = watching();
  const target = testEndpoint(temporary());
  const daemon = runDaemon(platformAt(root).place, target, undefined, chromeEnrolment(root, sourceWith([enrolled("a")]), watch.instrument, undefined, signIn).enrolment);
  await daemon.announced;
  await grantOver(target, { principal: { entry: "stdio", profile: "default" }, selection: { kind: "allAccounts", defaultLevel: "readWrite" }, newTools: "level", known: [], entries: [] });
  const client = await mcpAt(target, "default");
  const { record } = accountLayout(root, "a");
  const pidNow = (): number | undefined => watch.watched().at(-1)?.pid ?? (existsSync(record) ? JSON.parse(readFileSync(record, "utf8")).pid : undefined);
  return onScreen(async (windowsOf) => {
    const began = Date.now();
    let over = false;
    let silent: number | undefined;
    let seen: Awaited<ReturnType<typeof captured>> = {};
    const looking = (async () => {
      let answered = Date.now();
      while (!over) {
        const chrome = watch.watched().at(-1)?.chrome;
        const state = chrome === undefined ? "no Chrome yet" : ((await within(Effect.runPromise(chrome.call("Browser.getVersion", {})).then(() => "answers", () => "ended"), 1_000)) ?? "silent");
        if (state === "ended") return;
        if (state === "answers") answered = Date.now();
        const pid = pidNow();
        if (pid !== undefined && Date.now() - answered > (chrome === undefined ? 10_000 : 1_900)) {
          silent = answered - began;
          seen = await captured(pid, name);
          return;
        }
        await Bun.sleep(100);
      }
    })();
    const asked = client.called("whoami", { account: "a" }).then((reply) => errorClassOf(reply) ?? String(Reflect.get(Object(reply.result?.["structuredContent"]), "id")), (cause) => `lost: ${String(cause).slice(0, 60)}`);
    const answer = (await within(asked, 80_000)) ?? "none within 80 s";
    const answerMs = Date.now() - began;
    await Bun.sleep(3_000);
    over = true;
    await looking;
    const pid = pidNow();
    const windows = pid === undefined ? 0 : await windowsOf(pid);
    const last = watch.watched().at(-1)?.chrome;
    const step = last === undefined ? Promise.resolve(undefined) : Effect.runPromise(last.stopped).then((stopped) => stopped.step);
    const stopping = Date.now();
    client.close();
    await daemon.stop();
    const ended = await within(step, 45_000);
    return { answer, answerMs, silent, windows, ...seen, step: ended, stopMs: Date.now() - stopping };
  });
};

const sqlite = (file: string) => {
  const head = Buffer.alloc(15);
  const handle = openSync(file, "r");
  readSync(handle, head, 0, 15, 0);
  closeSync(handle);
  return head.toString() === "SQLite format 3";
};

const filesIn = (folder: string): ReadonlyArray<string> => readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((name) => statSync(path.join(folder, name)).isFile());

const holder = `import sqlite3,sys
name=sys.stdin.readline().rstrip("\\n")
c=sqlite3.connect(name,isolation_level=None); c.execute("BEGIN EXCLUSIVE")
print("held",flush=True)
sys.stdin.readline()`;

const signedOnce: SignIn = (tab) => Effect.asVoid(tab.evaluate(`fetch("/open/sign-in").then((response) => response.status)`));
const nothing: SignIn = () => Effect.void;

await Effect.runPromise(
  Effect.gen(function* () {
    yield* FixtureSite;
    yield* Effect.promise(async () => {
      const first = temporary();
      await seedAccounts(first, ["a"]);
      console.log("RECORD", JSON.stringify({ file: "none", state: "first start", ...(await engine(first, signedOnce, "first")) }));
      const template = accountLayout(first, "a").profile;
      const databases = filesIn(template).filter((name) => sqlite(path.join(template, name)));
      const plain = ["Local State", path.join("Default", "Preferences"), path.join("Default", "Secure Preferences")].filter((name) => existsSync(path.join(template, name)));
      console.log("RECORD", JSON.stringify({ databases, plain }));
      const cases = [["none", "as it was"], ...databases.flatMap((name) => [[name, "damaged"], [name, "held"]]), ...plain.map((name) => [name, "damaged"])] as const;
      for (const [file = "", state = ""] of cases) {
        const root = temporary();
        try {
          await seedAccounts(root, ["a"]);
          const profile = accountLayout(root, "a").profile;
          cpSync(template, profile, { recursive: true });
          const broken = path.join(profile, file);
          if (state === "damaged") writeFileSync(broken, Buffer.alloc(Math.max(4_096, statSync(broken).size), "damaged "));
          const lock = state === "held" ? Bun.spawn([process.platform === "win32" ? "python" : "python3", "-c", holder], { stdin: "pipe", stdout: "pipe", stderr: "inherit" }) : undefined;
          if (lock !== undefined) {
            lock.stdin.write(`${broken}\n`);
            lock.stdin.flush();
            const read = await lock.stdout.getReader().read();
            if (!new TextDecoder().decode(read.value).startsWith("held")) throw new Error(`${file} is not held.`);
          }
          const name = `${file.replaceAll(/\W+/g, "-")}-${state}`;
          const now = await engine(root, nothing, name);
          lock?.kill();
          await lock?.exited;
          const next = await engine(root, nothing, `${name}-next`);
          console.log("RECORD", JSON.stringify({ file, state, ...now, next: next.answer, nextStep: next.step, nextAlert: next.alert }));
        } catch (cause) {
          console.log("RECORD", JSON.stringify({ file, state, failed: String(cause).slice(0, 300) }));
        } finally {
          try {
            rmSync(root, { recursive: true, force: true });
          } catch {}
        }
      }
    });
  }).pipe(Effect.provide(layerWith({ ports: fixedPorts })), Effect.scoped),
);
process.exit(0);
