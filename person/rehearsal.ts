import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Effect, Layer, Logger, ManagedRuntime } from "effect";
import { FixtureSite, fixedPorts, layerWith } from "../../../fixtures/site/site.ts";

const [variant = "plain", userHash = "", passwordHash = ""] = process.argv.slice(2);
const base = "C:\\run";
const folder = path.join(base, "folder");
const files = path.join(base, "files");
mkdirSync(files, { recursive: true });
const reads = path.join(files, "reads.json");
const held = [
  { tool: "whoami", input: {} },
  { tool: "get_conversation", input: { id: "c-1" } },
  { tool: "list_conversations", input: {} },
  { tool: "get_conversation", input: {}, from: { id: { read: 2, at: ["id"] } } },
  { tool: "get_conversation", input: { id: "no-such-conversation" }, also: [404] },
];
writeFileSync(reads, JSON.stringify(variant === "plan" ? held : held.slice(0, 1)));
const withoutSubject = () => {
  const [site, own] = ["fixtures/site/recipe", path.join(files, "recipe")];
  mkdirSync(own, { recursive: true });
  copyFileSync(path.join(site, "icon.svg"), path.join(own, "icon.svg"));
  const document = JSON.parse(readFileSync(path.join(site, "recipe.json"), "utf8"));
  for (const name of ["getConversation", "listConversations"]) delete document.operations[name].subject;
  writeFileSync(path.join(own, "recipe.json"), JSON.stringify(document));
  return own;
};
const recipe = variant === "plan" ? withoutSubject() : "fixtures/site/recipe";
const log = path.join(base, "rehearsal.log");
writeFileSync(log, "");
const say = (line: string) => appendFileSync(log, `${line}\n`);
const hashOf = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex");

const runtime = ManagedRuntime.make(Layer.merge(layerWith({ ports: { ...fixedPorts, origin: 0 } }), Logger.layer([])));
const { origin } = await runtime.runPromise(FixtureSite);
const page = (title: string, body: string) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });
const to = (location: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { location, ...headers } });
const form = page.bind(undefined, "Sign in", `<h1>Sign in</h1><form method="post" action="/login-submit"><label>Email or phone <input type="text" name="session_key" autocomplete="username"></label><label>Password <input type="password" name="session_password" autocomplete="current-password"></label><button>Sign in</button></form>`);
const code = String(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0).padStart(10, "0").slice(-6);
const seen = { form: 0, submitted: 0, codes: 0, right: false };
const begun = Date.now();
const asked: Array<readonly [number, string]> = [];
const mails: Array<{ readonly id: string; readonly from: string; readonly subject: string; readonly body: string; readonly at: number }> = [
  { id: "m-1", from: "Bank", subject: "Your code is 111111", body: "Private", at: Date.now() - 60_000 },
  { id: "m-2", from: "Example", subject: "Here is your verification code 222222", body: "Old", at: Date.now() - 86_400_000 },
  ...(variant === "mail-older" ? [{ id: "m-4", from: "Example", subject: "Here is your verification code 333333", body: "Older", at: Date.now() - 1_020_000 }] : []),
];

const signedIn = async () => {
  const reply = await fetch(`${origin}/session`, { method: "POST", body: JSON.stringify({ account: "a" }) });
  const headers = new Headers({ location: "/feed/" });
  for (const cookie of reply.headers.getSetCookie()) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
};

const front = Bun.serve({
  hostname: "127.0.0.1",
  port: fixedPorts.origin,
  idleTimeout: 0,
  fetch: async (request) => {
    const url = new URL(request.url);
    const at = `${request.method} ${url.pathname}`;
    asked.push([Math.round((Date.now() - begun) / 1000), at]);
    if (at === "GET /login" && variant === "elsewhere" && url.hostname !== "localhost") return to(`http://localhost:${fixedPorts.origin}/login`);
    if (at === "GET /login") return (seen.form++, form());
    if (at === "POST /login-submit") {
      seen.submitted++;
      const given = new URLSearchParams(await request.text());
      seen.right = hashOf(given.get("session_key") ?? "") === userHash && hashOf(given.get("session_password") ?? "") === passwordHash;
      if (!seen.right || variant === "refused") return to("/login?again=1");
      if (variant.startsWith("address")) return to(`/refused?session_key=${encodeURIComponent(given.get("session_key") ?? "")}`);
      if (variant.startsWith("code") || variant.startsWith("mail")) {
        if (variant !== "mail-none" && variant !== "mail-older") mails.push({ id: "m-3", from: "Example", subject: variant === "code-subject" || variant === "mail-zone" ? `Here is your verification code ${code}` : "Your verification code", body: `Use ${variant === "code-wrong" ? "000000" : code} to finish signing in.`, at: Date.now() });
        return to("/checkpoint/challenge/verify");
      }
      if (variant === "puzzle" || variant === "phone") return to(`/checkpoint/challenge/${variant}`);
      return signedIn();
    }
    if (at === "GET /checkpoint/challenge/verify") return page("Security verification", `<h1>Let us do a quick check</h1><p>Enter the code that we sent to your email address.</p><form method="post" action="/checkpoint/submit"><label>Code <input type="text" name="pin"></label><button>Submit</button></form>`);
    if (at === "POST /checkpoint/submit") {
      seen.codes++;
      return new URLSearchParams(await request.text()).get("pin") === code ? signedIn() : to("/checkpoint/challenge/verify?again=1");
    }
    if (at === "GET /checkpoint/challenge/puzzle") return page("Security verification", `<h1>Pick the picture that is the right way up</h1><button>Start the puzzle</button>`);
    if (at === "GET /checkpoint/challenge/phone") return page("Security verification", `<h1>Add a phone number</h1><form><label>We text you a number <input type="text" name="phone"></label><button>Send</button></form>`);
    if (at === "GET /refused") {
      if (variant === "address-crash") setTimeout(() => Bun.spawnSync(["taskkill", "/T", "/F", "/PID", String(child.pid)]), 150);
      return new Response('<!doctype html><script>location.replace("/feed/")</script>', { status: 403, headers: { "content-type": "text/html" } });
    }
    if (at === "GET /feed/") return page("Feed", "<h1>Feed</h1>");
    const headers = new Headers(request.headers);
    headers.delete("host");
    const body = request.method === "GET" ? undefined : await request.arrayBuffer();
    return fetch(`${origin}${url.pathname}${url.search}`, { method: request.method, headers, redirect: "manual", ...(body === undefined ? {} : { body }) });
  },
});

const mail = { name: 0, secret: 0, right: false, listed: 0, queries: new Array<string>(), opened: new Array<string>() };
const away = variant === "mail-zone" ? 12_600_000 : 0;
const timeOf = (at: number) => new Date(at + away).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const rowOf = ({ id, from, subject, at }: (typeof mails)[number]) => `<li role="option" tabindex="0" aria-label="Unread ${from} ${subject} ${Date.now() - at > 43_200_000 ? "Yesterday" : timeOf(at)}" onclick="fetch('/open?id=${id}').then((reply) => reply.text()).then((text) => { document.querySelector('main').innerHTML = text; })">${from}: ${subject}</li>`;
const mailPage = (rows: ReadonlyArray<string>, heading: string) => page("Mail", `<form action="/mail/0/search"><input type="search" name="q" aria-label="Search for mail" autocomplete="off"></form><h2>${heading}</h2><ul role="listbox">${rows.join("")}</ul><main></main>`);
const mailbox = Bun.serve({
  hostname: "127.0.0.1",
  port: 8790,
  idleTimeout: 0,
  fetch: async (request) => {
    const url = new URL(request.url);
    const at = `${request.method} ${url.pathname}`;
    if (at === "GET /login.srf") return page("Sign in", `<h1>Sign in</h1><form method="post" action="/login.srf"><label>Email <input type="email" name="loginfmt"></label><button>Next</button></form>`);
    if (at === "POST /login.srf") {
      mail.name++;
      mail.right = hashOf(new URLSearchParams(await request.text()).get("loginfmt") ?? "") === userHash;
      if (variant === "mail-check") return page("Help us protect your account", `<h1>Help us protect your account</h1><p>Approve the request on your phone.</p>`);
      return to("/ppsecure/post.srf");
    }
    if (at === "GET /ppsecure/post.srf") return page("Enter password", `<h1>Enter password</h1><form method="post" action="/ppsecure/post.srf"><label>Password <input type="password" name="passwd"></label><button>Sign in</button></form>`);
    if (at === "POST /ppsecure/post.srf") {
      mail.secret++;
      mail.right &&= hashOf(new URLSearchParams(await request.text()).get("passwd") ?? "") === passwordHash;
      return page("Stay signed in?", `<h1>Stay signed in?</h1><button onclick="location.href='/mail/0/inbox'">No</button><button onclick="location.href='/mail/0/kept'">Yes</button>`);
    }
    if (at === "GET /mail/0/inbox") return (mail.listed++, mailPage(mails.map(rowOf), "Inbox"));
    if (at === "GET /mail/0/search") {
      const query = url.searchParams.get("q") ?? "";
      mail.queries.push(query);
      return mailPage(mails.filter(({ from }) => query === "from:example.com" && from === "Example").toSorted((left, right) => right.at - left.at).map(rowOf), "Results");
    }
    if (at === "GET /open") {
      const one = mails.find(({ id }) => id === url.searchParams.get("id"));
      mail.opened.push(one?.id ?? "none");
      return new Response(`<div role="document" aria-label="Message body"><p>${one?.body ?? ""}</p></div>`, { headers: { "content-type": "text/html" } });
    }
    return new Response("not found", { status: 404 });
  },
});

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "CI"));
const program = (...args: ReadonlyArray<string>) => Bun.spawn([process.execPath, "apps/engine/test/live-reads.ts", ...args], { env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
const child = program(recipe, folder, reads);
const read = async (stream: ReadableStream<Uint8Array>) => {
  const decoder = new TextDecoder();
  for await (const part of stream) appendFileSync(log, decoder.decode(part, { stream: true }));
};
let ended = false;
const stops = async () => {
  while (!ended) {
    if (existsSync(path.join(base, "stop"))) return Bun.spawnSync(["taskkill", "/T", "/F", "/PID", String(child.pid)]);
    await Bun.sleep(300);
  }
};
const stopping = stops();
await Promise.all([read(child.stdout), read(child.stderr)]);
const result = await child.exited;
ended = true;
await stopping;
const first = asked.length;
let [second, forgotten] = [-1, -1];
if (variant === "plan" && result === 0) {
  const again = path.join(files, "again.json");
  writeFileSync(again, JSON.stringify([{ tool: "whoami", input: {} }]));
  const run = program(recipe, folder, again);
  await Promise.all([read(run.stdout), read(run.stderr)]);
  second = await run.exited;
  const forget = program("--forget", recipe, folder);
  await Promise.all([read(forget.stdout), read(forget.stderr)]);
  forgotten = await forget.exited;
}
say(`FIRST ${asked.slice(0, first).map(([at, what]) => `${at}s ${what}`).join(", ")}`);
say(`AGAIN ${asked.slice(first).map(([at, what]) => `${at}s ${what}`).join(", ")}`);
say(`RESULT ${JSON.stringify({ variant, code: result, second, forgotten, form: seen.form, submitted: seen.submitted, right: seen.right, codes: seen.codes, folder: existsSync(folder), mail })}`);
mailbox.stop(true);
front.stop(true);
await runtime.dispose();
process.exit(0);
