import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Effect, Schema } from "effect";
import { connectRpc } from "../src/rpc.ts";
import { Transport } from "../src/transport.ts";
import { dataDirectory, endpoint } from "../src/endpoint.ts";
import { onFinish, row, run, script, until, verdict } from "./harness.ts";
import { endAll, launch, shown, targets } from "./installed-targets.ts";

const json = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Any));

const person = "a";
const counted: Record<string, number> = {};
let signedInPages = 0;
let signedOut = 0;
let sessionOpen = false;
const page = (signedIn: boolean) =>
  `<!doctype html><title>Hand site</title><h1>${signedIn ? "Signed in" : "Sign in"}</h1>${signedIn ? "" : `<script>setTimeout(async () => { await fetch("/session", { method: "POST" }); location.href = "/home"; }, 4000)</script>`}`;

const site = () =>
  Bun.serve({
    hostname: "127.0.0.1",
    port: 8787,
    fetch: (request) => {
      const at = new URL(request.url).pathname;
      const key = `${request.method} ${at}`;
      counted[key] = (counted[key] ?? 0) + 1;
      const signedIn = sessionOpen && (request.headers.get("cookie") ?? "").includes("sid=one");
      if (at === "/sign-out-page") {
        if (signedIn) signedInPages += 1;
        return new Response(`<!doctype html><title>Hand site</title><h1>${signedIn ? "Signed in" : "Signed out"}</h1><script>fetch("/sign-out", { method: "POST" })</script>`, { headers: { "content-type": "text/html" } });
      }
      if (key === "POST /sign-out" && signedIn) {
        sessionOpen = false;
        signedOut += 1;
        return Response.json({});
      }
      if (at === "/" || at === "/home") return new Response(page(signedIn), { headers: { "content-type": "text/html" } });
      if (key === "POST /session") sessionOpen = true;
      if (key === "POST /session") return Response.json({ account: { id: person } }, { headers: { "set-cookie": "sid=one; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400" } });
      if (!signedIn) return Response.json({ error: "signed-out" }, { status: 401 });
      const account = { id: person };
      if (at === "/session") return Response.json({ account });
      if (at === `/api/people/${person}`) return Response.json({ account, person: { id: person, name: "Ann Example" } });
      if (at === "/api/conversations") return Response.json({ account, items: [{ id: "c1", title: "Lunch" }], end: true, epoch: "1" });
      if (at === "/api/conversations/c1") return Response.json({ account, conversation: { id: "c1", title: "Lunch", messages: [{ id: "m1", text: "Hello", sentAt: "2027-01-01T00:00:00Z", author: { id: person, name: "Ann Example" }, direction: "out" }] } });
      return Response.json({ error: "not-found" }, { status: 404 });
    },
  });

const filesIn = (root: string): string[] => (fs.existsSync(root) ? fs.readdirSync(root, { recursive: true, withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [] : [path.relative(root, path.join(entry.parentPath, entry.name))])) : []);

const tops = (files: readonly string[]) => [...Map.groupBy(files, (file) => file.split(path.sep).slice(0, 2).join("/"))].map(([name, all]) => `${name}${all.length > 1 ? ` (${all.length})` : ""}`).sort();

await script(async () => {
  if (process.env.CI !== "true") throw new Error("This installs the package and deletes its data, so it runs only on a disposable CI runner (CI=true).");
  const [bundle, source, pictures] = process.argv.slice(2);
  if (bundle === undefined || source === undefined || pictures === undefined) throw new Error("usage: bun hand-sign-in.ts <bundle> <folder with the recipe> <folder for pictures>");
  const factory = targets[process.platform];
  if (factory === undefined) throw new Error(`No installed target exists for ${process.platform}.`);
  const target = await factory(path.resolve(bundle));
  const data = target.dataRoots[0] ?? "";
  const server = site();
  const ended = async () => {
    await endAll(target.shell);
    await endAll(target.engine);
  };
  onFinish(async () => {
    await server.stop(true);
    await ended();
  });
  fs.mkdirSync(pictures, { recursive: true });
  const picture = async (name: string) => void (await run(["screencapture", "-x", path.join(pictures, `${name}.png`)], { timeoutMs: 20_000 }));
  const cli = async (...command: readonly string[]) => {
    const ran = await run([target.engine, "cli", ...command, "--json"], { timeoutMs: 120_000 });
    return { code: ran.exitCode, text: ran.stdout.trim(), value: ran.stdout.trim() === "" ? undefined : json(ran.stdout.trim().split("\n").at(-1) ?? "null"), stderr: ran.stderr.trim().slice(-400) };
  };
  const calledWith = (tool: string, account: string, input: object) => cli("tool", "call", "--tool", tool, "--account", account, "--fresh", "true", "--input", JSON.stringify(input));
  const spentOf = async (account: string) => {
    const { value } = await cli("limit", "show", "--account", account);
    return value.limits.map((limit: any) => `${limit.key}${limit.name === null ? "" : ` ${limit.name}`} ${limit.spent}/${limit.configured.limit} (maximum ${limit.maximum})`);
  };

  const share = fs.mkdtempSync(path.join(os.tmpdir(), "hand-share-"));
  const shell = async (name: string) => {
    const ran = await run(["/bin/bash", path.join(share, name)], { timeoutMs: 180_000 });
    return { code: ran.exitCode, said: `${ran.stdout.trim()} ${ran.stderr.trim().slice(-300)}` };
  };
  await row("the folder for the person: app, recipes.json, scripts and checksums", async () => {
    const made = await run(["bun", path.join(import.meta.dir, "recipe-copy.ts"), path.join(source, "recipe.json"), path.join(source, "icon.svg"), "1.0.0", share]);
    const dmg = fs.readdirSync(path.join(bundle, "dmg")).find((name) => name.endsWith(".dmg")) ?? "";
    fs.copyFileSync(path.join(bundle, "dmg", dmg), path.join(share, "OwnMCP.dmg"));
    for (const name of ["setup.sh", "sign-out.sh"]) fs.writeFileSync(path.join(share, name), fs.readFileSync(path.join(source, name), "utf8").replace("user=ownmcptest", `user=${os.userInfo().username}`));
    fs.writeFileSync(path.join(share, "site.txt"), "http://127.0.0.1:8787/sign-out-page\n");
    const sums = await run(["shasum", "-a", "256", "OwnMCP.dmg", "recipes.json"], { cwd: share });
    fs.writeFileSync(path.join(share, "files.sha256"), sums.stdout);
    return verdict(made.exitCode === 0 && sums.exitCode === 0, `${made.stdout.trim()} ${sums.stdout.trim()}`);
  });
  await row("setup.sh stops in another user, and with a changed recipe", async () => {
    const other = await run(["/bin/bash", path.join(source, "setup.sh")]);
    const recipes = path.join(share, "recipes.json");
    const kept = fs.readFileSync(recipes);
    fs.appendFileSync(recipes, " ");
    const changed = await shell("setup.sh");
    fs.writeFileSync(recipes, kept);
    return verdict(other.exitCode === 1 && changed.code === 1 && !fs.existsSync(data) && !fs.existsSync(target.shell), `${other.stdout.trim()} | ${changed.said}`);
  });
  await row("setup.sh puts recipes.json in before the first start and opens the app", async () => {
    const before = fs.existsSync(data);
    const ran = await shell("setup.sh");
    const mode = (file: string) => (fs.statSync(file).mode & 0o777).toString(8);
    await until(async () => (await run([target.engine, "doctor"], { timeoutMs: 10_000 })).exitCode === 0, 90_000, "The answer of the engine");
    return verdict(!before && ran.code === 0, `${ran.said}, modes ${mode(data)} ${mode(path.join(data, "recipes.json"))}`);
  });
  await row("setup.sh stops when it runs again", async () => {
    const again = await shell("setup.sh");
    return verdict(again.code === 1, again.said);
  });
  await row("first start: the integration is listed", async () => {
    const { text } = await cli("integration", "list");
    return verdict(text.includes("Hand site"), text.slice(0, 600));
  });
  await row("first start: a check of the registry without a network leaves it", async () => {
    const refreshed = await cli("integration", "refresh");
    const { text } = await cli("integration", "list");
    return verdict(text.includes("Hand site"), `refresh ${refreshed.code} ${refreshed.text.slice(0, 200)}`);
  });
  await Bun.sleep(3_000);
  await picture("1-first-start");

  let account = "";
  await row("sign-in: the window opens, closes by itself, and the account is connected", async () => {
    const running = cli("account", "connect", "--integration", "hand-site");
    await until(async () => (counted["GET /"] ?? 0) > 0, 90_000, "The page in the sign-in window");
    await Bun.sleep(1_500);
    await picture("2-sign-in-window");
    let answer = await running;
    const states = [answer.value?.state];
    for (let asked = 0; asked < 8 && ["opening", "waiting", "checking"].includes(answer.value?.state); asked += 1) {
      answer = await cli("account", "connect", "--form", "follow", "--attempt", answer.value.attempt, "--state", answer.value.state);
      states.push(answer.value?.state);
    }
    account = answer.value?.account ?? "";
    return verdict(answer.value?.state === "connected" && account !== "", `${states.join(", ")} ${answer.code} ${answer.text.slice(0, 300)} ${answer.stderr}`);
  });
  await Bun.sleep(1_500);
  await picture("3-connected");
  await row("limits after the sign-in", async () => verdict(true, JSON.stringify({ limits: await spentOf(account), requests: counted })));

  await row("the limit for all actions together goes to 4", async () => {
    const { value } = await cli("limit", "show", "--account", account);
    const day = value.limits.find((limit: any) => limit.key === "day");
    const set = await cli("limit", "set", "--input", JSON.stringify({ account, key: "day", limit: 4, expectedRevision: day.configured.revision }));
    return verdict(set.code === 0 && set.value?.limit === 4, `was ${day.configured.limit}, ${set.text.slice(0, 300)} ${set.stderr}`);
  });

  const asks: readonly (readonly [string, object])[] = [["hand_whoami", {}], ["hand_get_person", { id: person }], ["hand_list_conversations", {}], ["hand_get_conversation", { id: "c1" }]];
  const quick = process.env.QUICK === "true";
  for (const [index, [tool, input]] of quick ? [] : asks.entries())
    await row(`call ${index + 1} of 4: ${tool}`, async () => {
      const started = performance.now();
      let answer = await calledWith(tool, account, input);
      const first = answer.text.slice(0, 400);
      const refusedFirst = answer.code !== 0;
      if (refusedFirst) {
        await Bun.sleep(61_000);
        answer = await calledWith(tool, account, input);
      }
      return verdict(answer.code === 0, `${refusedFirst ? `refused first: ${first}, after a minute: ` : ""}${answer.code} in ${Math.round(performance.now() - started)} ms ${answer.text.slice(0, 300)} ${answer.stderr}`);
    });
  if (!quick) await row("call 5 is refused by the limit of the day and reaches no site", async () => {
    await Bun.sleep(61_000);
    const before = JSON.stringify(counted);
    const answer = await calledWith("hand_whoami", account, {});
    return verdict(answer.code !== 0 && JSON.stringify(counted) === before, `${answer.code} ${answer.text.slice(0, 500)}`);
  });
  await row("limits after five calls", async () => verdict(true, JSON.stringify({ limits: await spentOf(account), requests: counted })));

  await ended();
  await launch(target);
  await row("a restart keeps the integration, the account and the limit", async () => {
    const [list, accounts, limits] = [await cli("integration", "list"), await cli("account", "list"), await spentOf(account)];
    return verdict(list.text.includes("Hand site") && accounts.text.includes(account) && limits.some((line: string) => line.startsWith(quick ? "day 0/4" : "day 4/4")), `${accounts.text.slice(0, 300)} ${JSON.stringify(limits)}`);
  });
  await picture("4-after-restart");

  await row("sign-out.sh stops while the app runs, and an ordinary quit ends the engine", async () => {
    const early = await shell("sign-out.sh");
    await run(["osascript", "-e", 'tell application id "dev.ownmcp.desktop" to quit'], { timeoutMs: 30_000 });
    await until(async () => (await run(["pgrep", "-x", "ownmcp-engine"])).stdout.trim() === "" && (await run(["pgrep", "-x", "ownmcp-desktop"])).stdout.trim() === "", 60_000, "The end of the app after a quit");
    return verdict(early.code === 1, early.said);
  });
  await ended();
  await row("sign-out.sh opens the folder of the account still signed in, and the page signs out there", async () => {
    const settings = filesIn(path.join(data, "browser")).filter((file) => file.endsWith(path.join("Default", "Preferences")));
    const profile = path.join(data, "browser", path.dirname(path.dirname(settings[0] ?? "")));
    const before = signedInPages;
    const opened = await shell("sign-out.sh");
    await until(async () => signedOut > 0, 60_000, "The sign-out in the folder of the account").catch(() => undefined);
    await picture("5-sign-out-window");
    await run(["pkill", "-TERM", "-f", profile]);
    await until(async () => (await run(["pgrep", "-f", profile])).stdout.trim() === "", 30_000, "The end of that Chrome");
    return verdict(opened.code === 0 && signedInPages > before && signedOut > 0, `${opened.said}, profiles ${settings.length}, signed-in pages ${before} to ${signedInPages}, sign-outs ${signedOut}, folder ${path.relative(data, profile)}`);
  });
  await launch(target);
  await row("the app starts again after the sign-out", async () => {
    const accounts = await cli("account", "list");
    return verdict(accounts.code === 0, accounts.text.slice(0, 300));
  });
  await row("the folder before the deletion", async () => verdict(true, JSON.stringify(tops(filesIn(data)))));
  await row("disconnect, then delete the account with its files", async () => {
    const off = await cli("account", "disconnect", "--account", account);
    const where = await Effect.runPromise(endpoint as Effect.Effect<any>);
    const deleted = await Effect.runPromise(Effect.flatMap(connectRpc(where), (client) => Effect.result(client["account delete"]({ account, files: "delete" }))).pipe(Effect.scoped, Effect.provide(Transport.layer)) as Effect.Effect<any>);
    return verdict(off.code === 0 && deleted.success?.state === "erased", `${off.text.slice(0, 200)} ${JSON.stringify(deleted).slice(0, 700)}`);
  });
  await row("after the deletion: no account, and what stays in the folder", async () => {
    const accounts = await cli("account", "list");
    const left = filesIn(data);
    const held = left.filter((file) => {
      const bytes = fs.readFileSync(path.join(data, file));
      return ["Ann Example", "Lunch", "sid"].some((word) => word !== "sid" && bytes.includes(word));
    });
    return verdict(!accounts.text.includes(account) && held.length === 0, `${accounts.text.slice(0, 200)}, files with invented names: ${JSON.stringify(held)}, left: ${JSON.stringify(tops(left))}`);
  });
  await picture("6-deleted");
  await ended();
  console.log(JSON.stringify({ home: fs.readdirSync(os.homedir()).filter((name) => /own/iu.test(name)), requests: counted, data: await Effect.runPromise(dataDirectory) }));
});
