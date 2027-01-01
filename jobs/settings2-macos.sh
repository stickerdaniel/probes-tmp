bash .github/chrome-stable.sh
e=0
time bun run e2e:browser || e=1
bun test --timeout 120000 ./packages/browser/supervisor.test.ts || e=1
mkdir -p "$RUNNER_TEMP/out"
cat > "$RUNNER_TEMP/offer.ts" <<"PROBE"
import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const T = process.env["TREE"]!;
const { Effect, Duration }: any = await import(Bun.resolveSync("effect", `${T}/packages/browser`));
const { run, data }: any = await import(`${T}/packages/browser/test/chrome.ts`);
const { generation }: any = await import(`${T}/packages/browser/supervisor.ts`);
const { locate }: any = await import(`${T}/packages/browser/locator.ts`);
const { legacyLayout }: any = await import(`${T}/packages/browser/profile.ts`);
const sleep = (ms: number) => Effect.sleep(Duration.millis(ms));
const out = process.env["OUT"] ?? import.meta.dir;
const ways = (process.argv[2] ?? "today,automation,setting").split(",");
const secret = ["tide", "table", "9"].join("-");
const html = (body: string) => new Response(`<!doctype html><html lang="en"><body>${body}</body></html>`, { headers: { "content-type": "text/html", "cache-control": "no-store" } });
const site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (request) => {
  const { pathname } = new URL(request.url);
  const signedIn = (request.headers.get("cookie") ?? "").includes("sid=1");
  const cookie = { "set-cookie": "sid=1; Path=/; Max-Age=8640000; HttpOnly" };
  if (pathname === "/form") return html(`<form method="post" action="/enter"><input id="user" name="user" autocomplete="username webauthn"><input id="pass" name="pass" type="password" autocomplete="current-password"><button id="go">Sign in</button></form>`);
  if (pathname === "/script") return html(`<form id="f"><input id="user" autocomplete="username"><input id="pass" type="password" autocomplete="current-password"><button id="go">Sign in</button></form><script>f.onsubmit = async (e) => { e.preventDefault(); await fetch("/enter", { method: "POST", body: "x" }); location.href = "/feed"; }</script>`);
  if (pathname === "/enter") return new Response(null, { status: request.headers.get("sec-fetch-mode") === "navigate" ? 303 : 204, headers: { ...cookie, location: "/feed" } });
  return html(signedIn ? "<h1>Signed in</h1>" : "<h1>Nobody</h1>");
} });
const origin = `http://127.0.0.1:${site.port}`;
const marks = `(async () => {
  const names = []; for (let o = navigator; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) names.push(...Object.getOwnPropertyNames(o));
  const since = performance.now(); let credential; try { credential = String(await navigator.credentials.get({ password: true, mediation: "silent" })); } catch (e) { credential = String(e); }
  return JSON.stringify({ webdriver: navigator.webdriver, names: names.sort().join().length, globals: Object.getOwnPropertyNames(window).length, credential, conditional: await PublicKeyCredential.isConditionalMediationAvailable(), platform: await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(), capabilities: JSON.stringify(await PublicKeyCredential.getClientCapabilities?.()), inner: innerWidth + "x" + innerHeight, outer: outerWidth + "x" + outerHeight, chrome: Object.keys(window.chrome ?? {}).join(), plugins: navigator.plugins.length, cookie: navigator.cookieEnabled, permission: (await navigator.permissions.query({ name: "notifications" })).state });
})()`;
const rows = (profile: string) => {
  const found: Record<string, number> = {};
  for (const name of ["Login Data", "Login Data For Account"]) {
    const file = path.join(profile, "Default", name);
    if (!existsSync(file)) { found[name] = -1; continue; }
    const store = new Database(file, { readonly: true });
    found[name] = (store.query("select count(*) n from logins").get() as { n: number }).n;
    store.close();
  }
  return JSON.stringify(found);
};
let first: string | undefined;
const differ = (a: string, b: string) => { const [x, y] = [JSON.parse(a), JSON.parse(b)]; return JSON.stringify(Object.fromEntries(Object.keys(x).filter((k) => x[k] !== y[k]).map((k) => [k, [x[k], y[k]]]))); };
for (const way of ways) await run(Effect.gen(function* () {
  const directory = yield* data; const layout = legacyLayout(directory);
  const settings = (way === "setting" || way === "setting-old") ? { credentials_enable_service: false } : undefined;
  const file = path.join(layout.profile, "Default", "Preferences");
  const chrome = (yield* locate).executable;
  let executable = chrome;
  if (way === "automation") { executable = path.join(directory, "chrome"); writeFileSync(executable, `#!/bin/sh\nexec '${chrome}' --enable-automation "$@"\n`, { mode: 0o755 }); }
  if (settings !== undefined && way !== "setting-old") { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(settings)); }
  const visit = (label: string, pages: readonly string[], saves: boolean) => Effect.scoped(Effect.gen(function* () {
    const browser = yield* generation({ executable, layout, admission: Effect.void });
    const call = (m: string, p?: object, s?: string): any => browser.call(m, p, s);
    const { targetId } = yield* call("Target.createTarget", { url: "about:blank" });
    const { sessionId } = yield* call("Target.attachToTarget", { targetId, flatten: true });
    const value = (expression: string) => Effect.map(call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId), (r: any) => r.result?.value);
    const go = (at: string) => Effect.andThen(call("Page.navigate", { url: `${origin}${at}` }, sessionId), sleep(700));
    const shown = Effect.map(Effect.exit(call("Browser.getHistograms", { query: "PasswordBubble.DisplayDisposition" })), (r: any) => JSON.stringify((r.value?.histograms ?? []).map((h: any) => [h.count, h.buckets.map((b: any) => b.low)])));
    yield* go("/feed"); console.log(way, label, "at first:", yield* value("document.body.innerText"));
    for (const at of pages) {
      yield* go(at);
      if (at === pages[0]) { const seen = yield* value(marks); first ??= seen; console.log(way, label, "marks", seen === first ? "as at first" : differ(first!, seen)); }
      const filled = yield* value(`document.querySelector("#pass").matches(":autofill")`);
      if (filled) console.log(way, label, at, "is filled in by Chrome");
      for (const [id, text] of [["user", "ada@example.com"], ["pass", secret]] as const) {
        yield* value(`document.querySelector("#${id}").focus()`);
        for (const key of text) yield* call("Input.dispatchKeyEvent", { type: "char", text: key }, sessionId);
      }
      const spot = JSON.parse(yield* value(`(() => { const r = document.querySelector("#go").getBoundingClientRect(); return JSON.stringify({ x: r.x + 5, y: r.y + 5 }); })()`));
      for (const type of ["mousePressed", "mouseReleased"]) yield* call("Input.dispatchMouseEvent", { type, ...spot, button: "left", clickCount: 1 }, sessionId);
      yield* sleep(2000);
      console.log(way, label, at, "→", yield* value("document.body.innerText"), "| offers:", yield* shown);
      if (process.platform === "linux") Bun.spawnSync(["import", "-window", "root", path.join(out, `${way}-${label}${at.replace("/", "-")}.png`)]);
      if (saves && at === "/form" && process.platform === "linux") { Bun.spawnSync(["xdotool", "mousemove", "749", "385", "click", "1"]); yield* sleep(1200); }
    }
    if (!saves) { yield* value(`navigator.credentials.store(new PasswordCredential({ id: "x", password: "y" })).then(String)`); yield* sleep(1200); console.log(way, label, "after a script offers a password:", yield* shown); }
  }));
  if (way.endsWith("-old")) {
    yield* visit("before", ["/form"], true);
    console.log(way, "stored before:", rows(layout.profile)); const old = JSON.parse(readFileSync(file, "utf8")); writeFileSync(file, JSON.stringify({ ...old, ...settings }));
    yield* visit("after", ["/script"], false);
  } else yield* visit("new", ["/form", "/script"], false);
  console.log(way, "stored:", rows(layout.profile), "| setting after the end:", JSON.parse(readFileSync(file, "utf8")).credentials_enable_service);
}));
site.stop(true);
process.exit(0);
PROBE
TREE="$PWD" OUT="$RUNNER_TEMP/out" bun "$RUNNER_TEMP/offer.ts" today,setting,today,setting,setting-old,today || e=1
exit $e
