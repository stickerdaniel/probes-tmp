import { appendFileSync, copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Effect, Layer, Logger, ManagedRuntime } from "effect";
import { recipeSource } from "../../../fixtures/site/ports.ts";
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
const ownRecipe = () => {
  const [site, own] = ["fixtures/site/recipe", path.join(files, "recipe")];
  mkdirSync(own, { recursive: true });
  copyFileSync(path.join(site, "icon.svg"), path.join(own, "icon.svg"));
  const document = JSON.parse(recipeSource("recipe"));
  document.auth.checkpoint = [{ location: "/checkpoint/challenge" }];
  document.auth.signedOut = [{ location: "/login" }];
  if (variant === "plan") for (const name of ["getConversation", "listConversations"]) delete document.operations[name].subject;
  writeFileSync(path.join(own, "recipe.json"), JSON.stringify(document));
  return own;
};
const recipe = ownRecipe();
const log = path.join(base, "rehearsal.log");
writeFileSync(log, "");
const say = (line: string) => appendFileSync(log, `${line}\n`);
const hashOf = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex");

const runtime = ManagedRuntime.make(Layer.merge(layerWith({ ports: { ...fixedPorts, origin: 0 } }), Logger.layer([])));
const { origin } = await runtime.runPromise(FixtureSite);
const page = (title: string, body: string) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });
const to = (location: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { location, ...headers } });
const zh = !["code-body", "refused", "mail-check"].includes(variant);
const said = (english: string, chinese: string) => (zh ? chinese : english);
const field = () => `_R_${Math.random().toString(36).slice(2, 10)}_`;
const form = () =>
  page(
    said("Example Login", "登入 Example"),
    `<a href="/">Example</a><h1>${said("Sign in", "登入")}</h1><iframe title="Sign in with Google Button" srcdoc="<title>Sign In - Google Accounts</title><button>Google</button>"></iframe><button>${said("Sign in with Microsoft", "使用 Microsoft 登入")}</button><button>${said("Sign in with Apple", "使用 Apple 登入")}</button><form method="post" action="/login-submit"><label>${said("Email or phone", "Email 或手機號碼")} <input id="${field()}" type="text" name="session_key" autocomplete="username"></label><label>${said("Password", "密碼")} <input id="${field()}" type="password" name="session_password" autocomplete="current-password"></label><button type="button">${said("Show", "顯示密碼")}</button><label><input type="checkbox" checked>${said("Keep me logged in", "讓我保持登入")}</label><button>${said("Sign in", "登入")}</button></form>`,
  );
const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="red"/></svg>')}`;
const shapes = (mail: string) => {
  const [name = "", domain = ""] = mail.split("@");
  const [first = "", last = ""] = name.split(".");
  const [First, Last] = [first, last].map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`);
  const draw = `<script>const c = document.querySelector("canvas").getContext("2d"); c.font = "16px sans-serif"; c.fillText(${JSON.stringify(mail)}, 5, 20);</script>`;
  return [
    `<h2 style="text-transform:uppercase">${name}</h2>`,
    `<p>${First}.${Last}</p>`,
    `<p><span>${first}.</span><span>${last}</span></p>`,
    `<p><span>${first}.</span><wbr><span>${last}</span><span>@${domain}</span></p>`,
    `<h1>Welcome back, <span>${First} ${Last}</span></h1>`,
    `<button aria-label="Change the number">+886 912 345 678</button>`,
    `<button aria-label="Use another account">${mail}</button>`,
    `<a href="#" aria-label="Use another account">${mail}</a>`,
    `<button>Continue as <span aria-hidden="true">${mail}</span></button>`,
    `<a href="#">Continue as <span aria-hidden="true">${mail}</span></a>`,
    `<h1>Welcome back <span aria-hidden="true">${mail}</span></h1>`,
    `<h1>Your number <span aria-hidden="true">482915</span></h1>`,
    `<button><img alt="" src="${photo}">Continue</button>`,
    `<a href="#"><span style="display:inline-block;width:60px;height:60px;background-image:url('${photo}')"></span>Continue</a>`,
    `<h1><img alt="" src="${photo}"> Welcome back</h1>`,
    `<p>Write here</p><div contenteditable>secretword</div>`,
    `<p><b>4</b> <b>8</b> <b>2</b> <b>9</b> <b>1</b> <b>5</b></p>`,
    `<p>We call + 8 8 6 9 1 2 3</p>`,
    `<button><canvas width="300" height="60"></canvas>Continue</button>${draw}`,
    `<button>Continue <svg aria-hidden="true" width="300" height="30"><text x="5" y="20">${mail}</text></svg></button>`,
    `<style>.x::after{content:"${mail}"}</style><button class="x" aria-label="Continue">Continue </button>`,
    `<iframe width="500" height="80" srcdoc="<b>${first}.</b><i>${last}</i>"></iframe>`,
    `<h1>Welcome</h1><div aria-hidden="true" style="position:absolute;left:60px;top:12px">${mail}</div>`,
    `<p>${mail}</p><button title="${mail}">Send</button><img alt="${First} ${Last}" src="${photo}">`,
    `<select><option>${mail}</option></select><input placeholder="${name}"><table><tr><td>${mail}</td></tr></table>`,
  ];
};
const pathOf = (name: string) => (variant === "page-id" ? "/checkpoint/challenge/AgGx81hQd2Zk482915" : variant === "page-name" ? `/in/${name.split("@")[0]}/` : `/checkpoint/challenge/${variant}`);
const code = String(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0).padStart(10, "0").slice(-6);
const seen = { form: 0, submitted: 0, codes: 0, right: false, name: "" };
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
    if (at === "GET /login") return to(`/login/${url.search}`);
    if (at === "GET /login/") return (seen.form++, form());
    if (at === "POST /login-submit") {
      seen.submitted++;
      const given = new URLSearchParams(await request.text());
      seen.name = given.get("session_key") ?? "";
      seen.right = hashOf(given.get("session_key") ?? "") === userHash && hashOf(given.get("session_password") ?? "") === passwordHash;
      if (!seen.right || variant === "refused") return to("/login?again=1");
      if (variant.startsWith("address")) return to(`/refused?session_key=${encodeURIComponent(given.get("session_key") ?? "")}`);
      if (variant.startsWith("code") || variant.startsWith("mail")) {
        if (variant !== "mail-none" && variant !== "mail-older") mails.push({ id: "m-3", from: "Example", subject: variant === "code-subject" || variant === "mail-zone" ? `Here is your verification code ${code}` : "Your verification code", body: `Use ${variant === "code-wrong" ? "000000" : code} to finish signing in.`, at: Date.now() });
        return to("/checkpoint/challenge/verify");
      }
      if (variant.startsWith("page-")) return to(pathOf(seen.name));
      if (variant === "puzzle" || variant === "phone") return to(`/checkpoint/challenge/${variant}`);
      return signedIn();
    }
    if (at === "GET /checkpoint/challenge/verify") return page("Security verification", `<h1>${said("Let us do a quick check", "讓我們快速確認一下")}</h1><p>${said("Enter the code that we sent to your email address.", "請輸入我們寄到 p*****@example.invalid 的驗證碼。")}</p><form method="post" action="/checkpoint/submit"><label>${said("Code", "驗證碼")} <input type="text" name="pin"></label><button>${said("Submit", "提交")}</button></form>`);
    if (at === "POST /checkpoint/submit") {
      seen.codes++;
      return new URLSearchParams(await request.text()).get("pin") === code ? signedIn() : to("/checkpoint/challenge/verify?again=1");
    }
    if (variant.startsWith("page-") && at === `GET ${pathOf(seen.name)}`) return page("Check", shapes(seen.name)[Number(variant.slice(5)) - 1] ?? "<h1>One moment</h1>");
    if (at === "GET /checkpoint/challenge/puzzle") return page("Security verification", `<style>.own{background:red;color:red}h1{color:blue}</style><h1>Pick the picture that is the right way up</h1><p>Signed in as <span class="own">${seen.name}</span></p><img alt="you" width="60" height="60" src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="red"/></svg>')}"><button>Start the puzzle</button>`);
    if (at === "GET /checkpoint/challenge/phone") return page("Security verification", `<style>.own{background:red;color:red}h1{color:blue}</style><h1>${said("Add a phone number", "新增手機號碼")}</h1><a class="own" href="#">${seen.name}</a><form><label>${said("We text you a number", "我們會傳簡訊給您")} <input class="own" type="text" name="phone" value="${seen.name.split("@")[0]}"></label><button>${said("Send", "傳送")}</button></form>`);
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

const mail = { name: 0, secret: 0, sent: 0, right: false, listed: 0, queries: new Array<string>(), opened: new Array<string>() };
const away = variant === "mail-zone" ? 12_600_000 : 0;
const timeOf = (at: number) => new Date(at + away).toLocaleTimeString(said("en-US", "zh-TW"), { hour: "numeric", minute: "2-digit" });
const rowOf = ({ id, from, subject, at }: (typeof mails)[number]) => `<li role="option" tabindex="0" aria-label="Unread ${from} ${subject} ${Date.now() - at > 43_200_000 ? said("Yesterday", "昨天") : timeOf(at)}" onclick="fetch('/open?id=${id}').then((reply) => reply.text()).then((text) => { document.querySelector('main').innerHTML = text; })">${from}: ${subject}</li>`;
const mailPage = (rows: ReadonlyArray<string>, heading: string) => page("Mail", `<form action="/mail/0/search"><input type="search" name="q" aria-label="${said("Search for mail", "搜尋郵件、人員和其他")}" autocomplete="off"></form><h2>${heading}</h2><ul role="listbox">${rows.join("")}</ul><main></main>`);
const mailbox = Bun.serve({
  hostname: "127.0.0.1",
  port: 8790,
  idleTimeout: 0,
  fetch: async (request) => {
    const url = new URL(request.url);
    const at = `${request.method} ${url.pathname}`;
    if (at === "GET /mail/0/") return to("http://localhost:8790/common/oauth2/v2.0/authorize");
    if (at === "GET /common/oauth2/v2.0/authorize") return page("Sign in to your account", `<h1>Sign in</h1><form method="post" action="/common/login"><input type="email" id="i0116" name="loginfmt" aria-label="Enter your email, phone, or Skype."><input type="password" tabindex="-1" aria-hidden="true" style="position:absolute;left:-9999px"><button>Next</button></form><a href="#">Create a Microsoft account</a><button type="button">Sign-in options</button>`);
    if (at === "POST /common/login") {
      mail.name++;
      mail.right = hashOf(new URLSearchParams(await request.text()).get("loginfmt") ?? "") === userHash;
      if (variant === "mail-check") return page("Help us protect your account", `<h1>Help us protect your account</h1><p>Approve the request on your phone.</p>`);
      return to(`http://${variant === "mail-host" ? "localhost" : "127.0.0.1"}:8790/oauth20_authorize.srf${variant === "mail-choice" ? "?first=code" : ""}`);
    }
    if (at === "GET /oauth20_authorize.srf" && url.searchParams.has("first")) return page("Get a code to sign in", `<h1>Get a code to sign in</h1><button onclick="fetch('/sent')">Send code</button><button onclick="location.href='/oauth20_authorize.srf'">Use your password</button>`);
    if (at === "GET /sent") return (mail.sent++, new Response("sent"));
    if (at === "GET /oauth20_authorize.srf") return page("Enter password", `<h1>Enter password</h1><form method="post" action="/ppsecure/post.srf"><label>Password <input type="password" name="passwd"></label><button>Sign in</button></form>`);
    if (at === "POST /ppsecure/post.srf") {
      mail.secret++;
      mail.right &&= hashOf(new URLSearchParams(await request.text()).get("passwd") ?? "") === passwordHash;
      return page("Stay signed in?", `<h1>${said("Stay signed in?", "保持登入？")}</h1><button onclick="location.href='/mail/0/inbox'">${said("No", "否")}</button><button onclick="location.href='/mail/0/kept'">${said("Yes", "是")}</button>`);
    }
    if (at === "GET /mail/0/inbox") return (mail.listed++, mailPage(mails.map(rowOf), "Inbox"));
    if (at === "GET /mail/0/search") {
      const query = url.searchParams.get("q") ?? "";
      mail.queries.push(query);
      return mailPage(mails.filter(({ from }) => query === "from:example.com" && from === "Example").toSorted((left, right) => right.at - left.at).map(rowOf), said("Results", "結果"));
    }
    if (at === "GET /open") {
      const one = mails.find(({ id }) => id === url.searchParams.get("id"));
      mail.opened.push(one?.id ?? "none");
      return new Response(`<div role="document" aria-label="${said("Message body", "郵件本文")}"><p>${one?.body ?? ""}</p></div>`, { headers: { "content-type": "text/html" } });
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
say(`FIRST ${asked.slice(0, first).map(([at, what]) => `${at}s ${what.replace(/\/in\/[^/ ]+/u, "/in/<name>")}`).join(", ")}`);
say(`AGAIN ${asked.slice(first).map(([at, what]) => `${at}s ${what.replace(/\/in\/[^/ ]+/u, "/in/<name>")}`).join(", ")}`);
say(`RESULT ${JSON.stringify({ variant, code: result, second, forgotten, form: seen.form, submitted: seen.submitted, right: seen.right, codes: seen.codes, folder: existsSync(folder), mail })}`);
mailbox.stop(true);
front.stop(true);
await runtime.dispose();
process.exit(0);
