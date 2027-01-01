import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Effect, Schema } from "effect";
import { connectRpc } from "../src/rpc.ts";
import { Transport } from "../src/transport.ts";
import { socketIn } from "../src/endpoint.ts";
import { inherited, onFinish, row, run, script, until, verdict } from "./harness.ts";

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
  if (process.env.CI !== "true") throw new Error("This changes the account it runs in, so it runs only on a disposable CI runner (CI=true).");
  const [files, pictures, bundle] = process.argv.slice(2);
  if (files === undefined || pictures === undefined || bundle === undefined) throw new Error("usage: bun own-home.ts <files> <pictures> <bundle>");
  const real = os.homedir();
  const home = path.join(real, "ownmcp-test-run");
  const data = path.join(home, "Library", "Application Support", "dev.ownmcp.desktop");
  const own = { ...inherited(), HOME: home, CFFIXED_USER_HOME: home };
  const engine = path.join(home, "Applications", "OwnMCP.app", "Contents", "MacOS", "ownmcp-engine");
  const log = path.join(os.tmpdir(), "stand-in.log");
  fs.mkdirSync(pictures, { recursive: true });
  const server = site();
  onFinish(async () => {
    await server.stop(true);
    await run(["pkill", "-KILL", "-f", home]);
  });
  const picture = async (name: string) => void (await run(["screencapture", "-x", path.join(pictures, `${name}.png`)], { timeoutMs: 20_000 }));
  const shell = async (name: string, env: Record<string, string> = {}, ...given: readonly string[]) => {
    const out = path.join(os.tmpdir(), `${name}.out`);
    fs.rmSync(out, { force: true });
    fs.rmSync(`${out}.err`, { force: true });
    const child = Bun.spawn(["/bin/bash", path.join(files, name), ...given], { env: { ...inherited(), ...env }, stdin: "ignore", stdout: Bun.file(out), stderr: Bun.file(`${out}.err`) });
    const timer = setTimeout(() => child.kill("SIGKILL"), 240_000);
    const code = await child.exited.finally(() => clearTimeout(timer));
    return { code, said: `${fs.readFileSync(out, "utf8").trim()} ${fs.readFileSync(`${out}.err`, "utf8").trim().slice(-400)}`.replaceAll("\n", " / ") };
  };
  const cli = async (...command: readonly string[]) => {
    const ran = await run([engine, "cli", ...command, "--json"], { timeoutMs: 120_000, env: own });
    return { code: ran.exitCode, text: ran.stdout.trim(), value: ran.stdout.trim() === "" ? undefined : json(ran.stdout.trim().split("\n").at(-1) ?? "null"), stderr: ran.stderr.trim().slice(-400) };
  };
  const registered = async () => (await run(["/bin/bash", "-c", "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -dump | grep -ci ownmcp"], { timeoutMs: 60_000 })).stdout.trim();
  const outside = async () => ({
    keychains: (await run(["/bin/bash", "-c", "security list-keychains; security default-keychain"])).stdout.replaceAll(/\s+/gu, " ").trim(),
    ownKey: (await run(["security", "find-generic-password", "-s", "dev.ownmcp.desktop"])).exitCode,
    chromeKey: (await run(["security", "find-generic-password", "-s", "Chrome Safe Storage"])).exitCode,
    jobs: (await run(["/bin/bash", "-c", "launchctl list | grep -i ownmcp | grep -v application"])).stdout.trim(),
    agents: fs.existsSync(path.join(real, "Library", "LaunchAgents")) ? fs.readdirSync(path.join(real, "Library", "LaunchAgents")) : [],
    shared: fs.readdirSync("/tmp").filter((name) => /ownmcp.desktop/iu.test(name)),
    registered: await registered(),
  });
  const agents = path.join(real, "Library", "LaunchAgents");
  const services = async (names: string) => (await run(["/bin/bash", "-c", `launchctl print gui/$(id -u) | grep -iE '${names}' | grep -vE 'application[.]|MachPort' | grep -oE 'com[.]google[.][A-Za-z0-9._-]+' | sort -u`])).stdout.trim();
  const updater = async () => ({
    jobs: await services("googleupdater|keystone"),
    chrome: await services("com[.]google[.]Chrome[.]apps"),
    files: [agents, "/Library/LaunchAgents", "/Library/LaunchDaemons"].flatMap((folder) =>
      fs.readdirSync(folder).filter((name) => /google/iu.test(name)).sort().map((name) => {
        const file = path.join(folder, name);
        const { mode, uid, gid, ino, mtimeMs } = fs.statSync(file);
        const text = fs.readFileSync(file, "utf8").replace(/^.*?<dict>/su, "").replaceAll(/<[^>]*>|\s+/gu, " ").replaceAll(/ +/gu, " ");
        return `${file} ${(mode & 0o777).toString(8)} ${uid}:${gid} ${ino} ${mtimeMs}: ${text}`;
      }),
    ),
    versions: fs.existsSync(path.join(real, "Library", "Application Support", "Google", "GoogleUpdater")) ? fs.readdirSync(path.join(real, "Library", "Application Support", "Google", "GoogleUpdater")).sort() : [],
    ofTheTest: fs.existsSync(path.join(home, "Library", "Application Support", "Google")) ? fs.readdirSync(path.join(home, "Library", "Application Support", "Google")).sort() : [],
  });
  const login = path.join(real, "Library", "Keychains", "login.keychain-db");
  const traces = async () => {
    const dumped = (await run(["security", "dump-keychain", login], { timeoutMs: 30_000 })).stdout.split(/^keychain: /mu).slice(1);
    const part = (item: string, name: string) => (item.split("\n").find((line) => line.includes(name)) ?? "").split("=").slice(1).join("=").trim();
    const items = dumped.map((item) => `${part(item, '"svce"')}|${part(item, "0x00000007 ")}|${part(item, '"cdat"')}|${part(item, '"mdat"')}`).sort();
    const settings = async (domain: string) => Object.entries(json((await run(["/bin/bash", "-c", `defaults export ${domain} - | /usr/bin/python3 -I -c 'import plistlib,sys,json; print(json.dumps({k: repr(v)[:160] for k, v in plistlib.loads(sys.stdin.buffer.read()).items()}))'`])).stdout || "{}") as Record<string, string>).map(([name, value]) => `${name}=${value}`).sort();
    const { mtimeMs, size } = fs.statSync(login);
    return { file: `${mtimeMs} ${size}`, items, chrome: await settings("com.google.Chrome"), app: await settings("dev.ownmcp.desktop") };
  };
  const seen: { readonly stage: string; readonly state: Awaited<ReturnType<typeof traces>> }[] = [];
  const differs = (was: readonly string[], now: readonly string[]) => [...now.filter((one) => !was.includes(one)).map((one) => `+ ${one}`), ...was.filter((one) => !now.includes(one)).map((one) => `- ${one}`)];
  const stages: { readonly stage: string; readonly state: Awaited<ReturnType<typeof updater>> }[] = [];
  const stage = async (name: string) => {
    seen.push({ stage: name, state: await traces() });
    const state = await updater();
    if (JSON.stringify(state) !== JSON.stringify(stages.at(-1)?.state)) stages.push({ stage: name, state });
  };
  fs.mkdirSync(agents, { recursive: true });
  await stage("nothing ran");
  const browser = "/Applications/Google Chrome.app";
  await row("Chrome belongs to root and the updater of the system runs, as on the Mac of the test", async () => {
    const info = (key: string) => run(["/usr/libexec/PlistBuddy", "-c", `Print :${key}`, `${browser}/Contents/Info.plist`]).then(({ stdout }) => stdout.trim());
    const version = await info("CFBundleShortVersionString");
    const bundled = `${browser}/Contents/Frameworks/Google Chrome Framework.framework/Versions/${version}/Helpers/GoogleUpdater.app/Contents`;
    const owned = await run(["sudo", "chown", "-R", "root:wheel", browser], { timeoutMs: 60_000 });
    const installed = await run(["sudo", `${bundled}/MacOS/GoogleUpdater`, "--install", "--system", "--enable-logging"], { timeoutMs: 120_000 });
    const told = await run(["sudo", `${bundled}/Helpers/ksadmin`, "--register", "--system-store", "--productid", "com.google.Chrome", "--version", version, "--xcpath", browser, "--url", await info("KSUpdateURL")], { timeoutMs: 60_000 });
    const tickets = await run(["sudo", `${bundled}/Helpers/ksadmin`, "--print-tickets", "--system-store"], { timeoutMs: 60_000 });
    const usual = Bun.spawn([`${browser}/Contents/MacOS/Google Chrome`, "--no-first-run", "--no-default-browser-check", "about:blank"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    await Bun.sleep(35_000);
    usual.kill("SIGTERM");
    await usual.exited;
    await Bun.sleep(5_000);
    await stage("after the usual Chrome");
    const state = await updater();
    return verdict(owned.exitCode === 0 && installed.exitCode === 0 && state.files.some((file) => file.startsWith("/Library/LaunchDaemons/")) && !state.files.some((file) => file.startsWith(agents)), `Chrome ${version}, install ${installed.exitCode}, register ${told.exitCode} ${told.stderr.trim().slice(-200)}, tickets ${tickets.stdout.replaceAll(/\s+/gu, " ").slice(0, 400)}, ${JSON.stringify(state)}`);
  });
  await row("a second usual start of Chrome, and then a minute without any test", async () => {
    const usual = Bun.spawn([`${browser}/Contents/MacOS/Google Chrome`, "--no-first-run", "--no-default-browser-check", "about:blank"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    await Bun.sleep(25_000);
    usual.kill("SIGTERM");
    await usual.exited;
    await Bun.sleep(5_000);
    await stage("after a second usual Chrome");
    await Bun.sleep(60_000);
    await stage("after a minute without a test");
    return verdict(true, "done");
  });
  const usualUpdater = await updater();
  const before = await outside();
  const marker = path.join(os.tmpdir(), "before");
  fs.writeFileSync(marker, "");
  await Bun.sleep(1_100);
  const changedIn = async () => (await run(["/bin/bash", "-c", `find ${real} -newer ${marker} -not -path "${home}*" -not -path "${real}/work/*" -not -path "${real}/actions-runner/*" -not -path "${real}/runners/*" -type f 2>/dev/null`], { timeoutMs: 90_000 })).stdout.trim().split("\n").filter((line) => line !== "").map((line) => path.relative(real, line));

  await row("the files: recipes.json for the invented site and the checksums", async () => {
    const made = await run(["bun", path.join(import.meta.dir, "recipe-copy.ts"), path.join(files, "recipe.json"), path.join(files, "icon.svg"), "1.0.0", files]);
    const dmg = fs.readdirSync(path.join(bundle, "dmg")).find((name) => name.endsWith(".dmg")) ?? "";
    fs.copyFileSync(path.join(bundle, "dmg", dmg), path.join(files, "OwnMCP.dmg"));
    fs.writeFileSync(path.join(files, "site.txt"), "http://127.0.0.1:8787/sign-out-page\n");
    const sums = await run(["shasum", "-a", "256", "OwnMCP.dmg", "recipes.json"], { cwd: files });
    fs.writeFileSync(path.join(files, "files.sha256"), sums.stdout);
    return verdict(made.exitCode === 0 && sums.exitCode === 0, sums.stdout.trim());
  });
  await row("remove.sh stops without a test folder, and with a link in its place", async () => {
    const none = await shell("remove.sh");
    const other = fs.mkdtempSync(path.join(os.tmpdir(), "other-"));
    fs.writeFileSync(path.join(other, "started"), "");
    fs.symlinkSync(other, home);
    const linked = await shell("remove.sh");
    const start = await shell("start.sh");
    fs.unlinkSync(home);
    return verdict(none.code === 1 && linked.code === 1 && start.code === 1 && fs.existsSync(path.join(other, "started")), `${none.said} | ${linked.said} | ${start.said}`);
  });
  await row("start.sh opens the app with its own home folder", async () => {
    const ran = await shell("start.sh");
    return verdict(ran.code === 0, ran.said);
  });
  await row("start.sh stops when it runs again", async () => {
    const again = await shell("start.sh");
    return verdict(again.code === 1, again.said);
  });
  await stage("after start.sh");
  await row("the integration is listed", async () => {
    const { text } = await cli("integration", "list");
    return verdict(text.includes("Hand site"), text.slice(0, 120));
  });
  await Bun.sleep(3_000);
  await picture("1-first-start");
  let account = "";
  await row("sign-in: the window opens, closes by itself, and the account is connected", async () => {
    const running = shell("connect.sh");
    await until(async () => (counted["GET /"] ?? 0) > 0, 90_000, "The page in the sign-in window");
    await Bun.sleep(2_000);
    await picture("2-sign-in-window");
    const chromes = (await run(["/bin/bash", "-c", `ps -axo pid=,command= | grep -F 'user-data-dir=${data}/' | grep -v grep | cut -c1-260`])).stdout.trim();
    const ran = await running;
    account = (await cli("account", "list")).value?.accounts[0]?.selector ?? "";
    const again = await shell("connect.sh");
    const named = /WINDOW: (\d+)/u.exec(ran.said)?.[1];
    return verdict(ran.code === 0 && account !== "" && again.code === 1 && named !== undefined && chromes.split("\n").some((line) => line.trim().startsWith(`${named} `) && !line.includes("--type=")), `${ran.said} | ${again.said} | ${chromes}`);
  });
  await picture("3-connected");
  await stage("after the sign-in");
  await row("limit.sh sets 4, and a second run changes nothing", async () => {
    const [first, second] = [await shell("limit.sh"), await shell("limit.sh")];
    return verdict(first.code === 0 && second.code === 0 && first.said.includes("limit 4 a day, used 0"), `${first.said} | ${second.said}`);
  });
  const withStandIn = { STAND_IN_LOG: log };
  const claude = path.join(real, ".local", "bin", "claude");
  if (fs.existsSync(claude)) throw new Error(`${claude} is already there.`);
  fs.mkdirSync(path.dirname(claude), { recursive: true });
  fs.writeFileSync(claude, `#!/bin/bash\nexec ${process.execPath} ${path.join(import.meta.dir, "stand-in.ts")} "$@"\n`, { mode: 0o755 });
  await row("ask.sh: four questions work, and its words hold no name, text or identifier", async () => {
    const asked = await shell("ask.sh", withStandIn);
    return verdict(asked.code === 0 && ["1", "2", "3", "4"].every((number) => asked.said.includes(`Question ${number}: worked`)) && !/Ann|Lunch|Hello|c1/u.test(asked.said), asked.said.replaceAll("\n", " / "));
  });
  console.log(`what the assistant saw: ${fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "nothing"}`);
  await row("a fifth question is refused and reaches no site", async () => {
    await Bun.sleep(61_000);
    const reached = JSON.stringify(counted);
    await stage("after four questions");
    const fifth = await shell("ask.sh", withStandIn);
    return verdict(fifth.code === 1 && fifth.said.includes("Question 1: RateLimited") && JSON.stringify(counted) === reached, `the site before ${reached}, after ${JSON.stringify(counted)}; ${fifth.said.replaceAll("\n", " / ")} ${(fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "").trim().split("\n").at(-1)?.replace(/"tools":\[[^\]]*\],/u, "").replace(/"schema":.*?,"error"/u, '"error"').slice(0, 700)}`);
  });
  await row("sign-out.sh ends the app and opens its browser still signed in, and the page signs out there", async () => {
    const pages = signedInPages;
    const opened = await shell("sign-out.sh", {}, "agent");
    const port = /PORT: (\d+)/u.exec(opened.said)?.[1];
    const pagesThere = port === undefined ? "no port" : JSON.stringify(((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as readonly { url: string }[]).map(({ url }) => url));
    const listens = (await run(["/bin/bash", "-c", `lsof -nP -iTCP:${port} -sTCP:LISTEN | awk 'NR > 1 { print $9 }'`])).stdout.trim();
    await until(async () => signedOut > 0, 60_000, "The sign-out in the folder of the account").catch(() => undefined);
    await picture("4-sign-out-window");
    await run(["pkill", "-TERM", "-f", `user-data-dir=${data}`]);
    return verdict(opened.code === 0 && signedInPages > pages && signedOut > 0 && pagesThere.includes("sign-out-page") && listens.startsWith("127.0.0.1:") && !listens.includes("*"), `${opened.said}, pages ${pagesThere}, listens ${listens}, signed-in pages ${signedInPages - pages}, sign-outs ${signedOut}`);
  });
  await stage("after the sign-out");
  await row("the app itself deletes the account with its files", async () => {
    await until(async () => (await run(["pgrep", "-f", `user-data-dir=${data}`])).stdout.trim() === "", 30_000, "The end of that browser");
    Bun.spawn([path.join(path.dirname(engine), "ownmcp-desktop")], { env: own, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    await until(async () => (await run([engine, "doctor"], { env: own, timeoutMs: 10_000 })).exitCode === 0, 60_000, "The answer of the engine");
    const off = await cli("account", "disconnect", "--account", account);
    const deleted = await Effect.runPromise(Effect.flatMap(connectRpc(socketIn(data)), (client) => Effect.result(client["account delete"]({ account, files: "delete" }))).pipe(Effect.scoped, Effect.provide(Transport.layer)) as Effect.Effect<any>);
    const accounts = await cli("account", "list");
    const held = filesIn(data).filter((file) => fs.statSync(path.join(data, file)).isFile() && ["Ann Example", "Lunch"].some((word) => fs.readFileSync(path.join(data, file)).includes(word)));
    return verdict(off.code === 0 && deleted.success?.state === "erased" && !accounts.text.includes(account) && held.length === 0, `${JSON.stringify(deleted).slice(0, 500)} ${accounts.text.slice(0, 200)}, files with invented names ${JSON.stringify(held)}, left ${JSON.stringify(tops(filesIn(data)))}`);
  });
  await stage("after the account is deleted");
  const during = await outside();
  const wake = path.join(agents, "com.google.GoogleUpdater.wake.plist");
  const job = (program: string) => `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>Label</key><string>com.google.GoogleUpdater.wake</string><key>ProgramArguments</key><array><string>${program}</string></array><key>StartInterval</key><integer>3600</integer></dict></plist>`;
  const loads = async () => (await run(["/bin/bash", "-c", "launchctl print gui/$(id -u)/com.google.GoogleUpdater.wake >/dev/null 2>&1 && echo loaded || echo absent"])).stdout.trim();
  await row("planted: a new login item and an updater that points elsewhere end remove.sh, and both stay", async () => {
    const strange = path.join(agents, "dev.example.planted.plist");
    fs.writeFileSync(strange, "");
    const first = await shell("remove.sh");
    fs.unlinkSync(strange);
    fs.writeFileSync(wake, job("/usr/bin/true"));
    const second = await shell("remove.sh");
    const stays = fs.existsSync(wake) && fs.readFileSync(wake, "utf8") === job("/usr/bin/true");
    fs.unlinkSync(wake);
    return verdict(first.code === 1 && first.said.includes("dev.example.planted.plist") && second.code === 1 && second.said.includes("CALL ME") && stays && fs.existsSync(path.join(home, "agents")), `${first.said} | ${second.said}`);
  });
  await row("planted: an updater that points into the test folder is loaded", async () => {
    fs.writeFileSync(wake, job(path.join(home, "updater")));
    const loaded = await run(["/bin/bash", "-c", `launchctl bootstrap gui/$(id -u) '${wake}'`]);
    return verdict(loaded.exitCode === 0 && (await loads()) === "loaded", `${loaded.stderr.trim()} ${await loads()}`);
  });
  await row("remove.sh ends everything and deletes the test folder", async () => {
    const ran = await shell("remove.sh");
    const left = (await run(["pgrep", "-fl", "ownmcp-test-run"])).stdout.trim();
    return verdict(ran.code === 0 && ran.said.includes("had set up is removed") && !fs.existsSync(wake) && (await loads()) === "absent" && !fs.existsSync(home) && left === "" && !fs.existsSync("/tmp/dev_ownmcp_desktop_si.sock"), `${ran.said.replaceAll("\n", " / ")} ${left}`);
  });
  await row("the updater of the usual Chrome is as before", async () => {
    await stage("after remove.sh");
    const now = await updater();
    return verdict(JSON.stringify(now) === JSON.stringify(usualUpdater) && stages.slice(2).every(({ state }) => JSON.stringify({ ...state, ofTheTest: [], chrome: "" }) === JSON.stringify({ ...usualUpdater, ofTheTest: [], chrome: "" })), `at the end ${JSON.stringify({ ...now, files: now.files.length })}, same files ${JSON.stringify(now.files) === JSON.stringify(usualUpdater.files)}, stages ${JSON.stringify(stages.map(({ stage: name, state }) => ({ name, jobs: state.jobs, chrome: state.chrome, sameFiles: JSON.stringify(state.files) === JSON.stringify(usualUpdater.files), versions: state.versions, ofTheTest: state.ofTheTest })))}`);
  });
  await row("the login keychain holds the same items at every stage, and the settings of Chrome and the app are as before", async () => {
    const keys = (was: readonly string[], now: readonly string[]) => [...new Set(differs(was, now).map((line) => line.slice(2).split("=")[0] ?? ""))].sort();
    const steps = seen.slice(1).map(({ stage: name, state }, index) => {
      const was = seen[index]?.state ?? state;
      return { name, written: state.file !== was.file, file: state.file, items: state.items.length, changed: differs(was.items, state.items), chrome: keys(was.chrome, state.chrome), app: keys(was.app, state.app) };
    });
    const first = steps.findIndex(({ name }) => name === "after start.sh");
    const usual = new Set(steps.slice(0, first).flatMap(({ chrome }) => chrome));
    const tested = steps.slice(first);
    return verdict(first > 0 && tested.every((step) => step.items > 0 && step.changed.length === 0 && step.app.length === 0 && step.chrome.every((key) => usual.has(key))), JSON.stringify(steps));
  });
  await row("the real home folder, its keychains and login items are as before", async () => {
    const after = await outside();
    const { registered: _, ...rest } = after;
    const { registered: __, ...was } = before;
    const changed = await changedIn();
    console.log(`changed in the real home folder: ${JSON.stringify(changed)}`);
    console.log(`PASS note, ${changed.length} files changed in the real home folder, of these: ${JSON.stringify(changed.filter((file) => /google|chrom|ownmcp|keychains|launchagents/iu.test(file)))}`);
    return verdict(JSON.stringify(rest) === JSON.stringify(was) && !changed.some((file) => /ownmcp\.desktop|ownmcp-desktop|hand-site/iu.test(file)), JSON.stringify({ before, during, after }));
  });
  const keychains = async () => (await run(["/bin/bash", "-c", "security list-keychains -d user; security default-keychain -d user"])).stdout;
  const planted = async (name: string, change: (text: string) => string) => {
    const common = path.join(files, "common.sh");
    const kept = fs.readFileSync(common, "utf8");
    const was = await keychains();
    fs.writeFileSync(common, change(kept));
    const started = await shell("start.sh");
    const now = await keychains();
    fs.writeFileSync(common, kept);
    const removed = await shell("remove.sh");
    return { name, started, removed, changed: change(kept) !== kept, same: was === now && now === (await keychains()), made: fs.existsSync(home) };
  };
  const withoutHome = (text: string) => text.replace('inside() { env HOME="$home" CFFIXED_USER_HOME="$home" "$@"; }', 'inside() { "$@"; }');
  await row("planted: settings that do not follow HOME end start.sh before it changes a keychain", async () => {
    const { started, removed, changed, same, made } = await planted("unproven", withoutHome);
    return verdict(changed && started.code === 1 && started.said.includes("Nothing was changed") && removed.code === 0 && same && !made, `${started.said} | ${removed.said} | ${await keychains()}`);
  });
  await row("planted: a check that misses it, and start.sh restores the keychain list of this user", async () => {
    const { started, removed, changed, same, made } = await planted("unseen", (text) => withoutHome(text).replace(/redirected\(\) \{.*\}/u, "redirected() { true; }"));
    return verdict(changed && started.code === 1 && started.said.includes("is restored") && removed.code === 0 && same && !made, `${started.said} | ${removed.said} | ${await keychains()}`);
  });
});
