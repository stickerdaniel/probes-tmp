import { test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { startSite } from "../../../fixtures/site/harness.ts";
import { buildExtension } from "../build.ts";
import { openDesktop } from "./desktop.ts";
import { extensionIdOf, launchChrome, mouse } from "./review-d-launch.ts";
import { until } from "./until.ts";

const prelude = `(()=>{const log=globalThis.__log=[["start",Date.now()]];const at=()=>Math.round(performance.now());
const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){const t=at();const r=open.apply(this,a);r.addEventListener("success",()=>log.push(["database opened",t,at()]));return r};
const get=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(...a){const r=get.apply(this,a);r.addEventListener("success",()=>log.push(["marks read",at(),r.result]));return r};
const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){log.push(["marks written",at(),a[0]]);return put.apply(this,a)};
const query=chrome.tabs.query.bind(chrome.tabs);chrome.tabs.query=async(w)=>{const all=await query(w);if(log.length<60)log.push(["query",at(),all.map((t)=>[t.id,t.lastAccessed,t.active,t.status])]);return all};
const remove=chrome.tabs.remove.bind(chrome.tabs);chrome.tabs.remove=async(id)=>{log.push(["remove",at(),id]);return remove(id)};
})();\n`;

test.each(["close", "kill"] as const)("browser restart by %s", async (how) => {
  const folder = mkdtempSync(path.join(tmpdir(), "review-d-"));
  const [built, profile] = [path.join(folder, "extension"), path.join(folder, "profile")];
  mkdirSync(path.join(profile, "Default"), { recursive: true });
  writeFileSync(path.join(profile, "Default", "Preferences"), JSON.stringify({ extensions: { ui: { developer_mode: true } }, session: { restore_on_startup: 1 } }));
  const [site] = await Promise.all([startSite({ https: true, csrf: { httpOnly: true } }), buildExtension(built)]);
  writeFileSync(path.join(built, "worker.js"), prelude + readFileSync(path.join(built, "worker.js"), "utf8"));
  const at = (host: string) => { const url = new URL(site.site.secure?.origin ?? ""); url.hostname = host; return url.origin; };
  const [own, persons] = [at("127.0.0.1"), at("localhost")];
  const pins = [site.site.secure?.pin ?? ""];
  const desktop = await openDesktop(folder, profile, extensionIdOf(built));
  let chrome = await launchChrome(profile, built, pins);
  const look = () => chrome.inWorker(`chrome.tabs.query({}).then((all) => all.map(({ id, url, lastAccessed, active, status, discarded }) => ({ id, url, lastAccessed, active, status, discarded })))`);
  try {
    const page = await chrome.open(`${own}/home`);
    const connection = await desktop.connection();
    connection.status("ready");
    await chrome.release(page, own);
    await page.goTo(`${persons}/home`);
    await chrome.open(`${persons}/next`);
    console.log(how, "request", (await connection.request(own, "/home")).kind);
    console.log(how, "before", await look());
    for (let x = 60; x < 900; x += 60) { mouse("mousemove", String(x), "20"); await Bun.sleep(250); }
    console.log(how, "after the pointer was over every tab", await look());
    await Bun.sleep(5_000);
    console.log(how, "log of the first worker", JSON.stringify(await chrome.inWorker("globalThis.__log.filter(([what]) => what.startsWith('marks'))")));
    console.log(how, "end", await chrome.end(how));
    const before = desktop.connections.length;
    chrome = await launchChrome(profile, built, pins, ["--restore-last-session", `--load-extension=${built}`, "--disable-features=DisableLoadExtensionCommandLineSwitch"], true);
    const port = () => (desktop.connections.length > before ? true : undefined);
    const isThere = await until("the next native port", port, 12_000).catch(() => false);
    console.log(how, "extension loaded with the browser:", isThere, "pages", (await chrome.targets()).filter(({ type }) => type === "page").map(({ url }) => url));
    if (!isThere) {
      await chrome.call("Extensions.loadUnpacked", { path: built });
      await until("the next native port", port, 12_000);
    }
    await Bun.sleep(6_000);
    console.log(how, "log after the restart", JSON.stringify(await chrome.inWorker("globalThis.__log")));
    console.log(how, "tabs after the restart", JSON.stringify(await look()), "access", await chrome.origins());
    await chrome.endWorker();
    await Bun.sleep(1_000);
    await chrome.open(`${persons}/home`);
    await Bun.sleep(5_000);
    console.log(how, "tabs after one more start of the worker", JSON.stringify(await look()));
  } finally {
    await chrome.close();
    await desktop.close();
    await site.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}, 110_000);
