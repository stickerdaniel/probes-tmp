import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const chrome = { darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", win32: "C:/Program Files/Google/Chrome/Application/chrome.exe" }[process.platform as string] ?? "google-chrome";
const marks = { cookie: "cookiemark7731", localStorage: "localmark7732", indexedDb: "indexedmark7733", cachedReply: "cachemark7734", history: "historymark7735", engineReply: "enginemark7736", engineReplyNoStore: "enginenostore7737", pageReplyNoStore: "pagenostore7738" };
const page = `<!doctype html><title>x</title><script type="module">
document.cookie = "sid=${marks.cookie}; max-age=864000; path=/";
localStorage.setItem("k", "${marks.localStorage}");
await (await fetch("/cached")).text();
const asTheEngine = { method: "GET", mode: "same-origin", credentials: "include", redirect: "manual", cache: "no-store" };
await (await fetch("/engine", asTheEngine)).arrayBuffer();
await (await fetch("/engine-no-store", asTheEngine)).arrayBuffer();
await (await fetch("/page-no-store")).text();
await new Promise((done, fail) => { const open = indexedDB.open("d", 1); open.onupgradeneeded = () => open.result.createObjectStore("s"); open.onsuccess = () => { const t = open.result.transaction("s", "readwrite"); t.objectStore("s").put({ text: "${marks.indexedDb}" }, "a"); t.oncomplete = done; t.onerror = fail; }; });
await fetch("/done");
</script>`;
const done = Promise.withResolvers<void>();
const server = Bun.serve({
  port: 0,
  fetch: ({ url }) => {
    const { pathname } = new URL(url);
    if (pathname === "/done") done.resolve();
    if (pathname === "/cached") return new Response(marks.cachedReply.repeat(200), { headers: { "cache-control": "private, max-age=86400", "content-type": "text/plain" } });
    const reply = (mark: string, control: string) => new Response(mark.repeat(200), { headers: { "cache-control": control, "content-type": "application/json" } });
    if (pathname === "/engine") return reply(marks.engineReply, "private, max-age=86400");
    if (pathname === "/engine-no-store") return reply(marks.engineReplyNoStore, "no-store");
    if (pathname === "/page-no-store") return reply(marks.pageReplyNoStore, "no-store");
    return new Response(page, { headers: { "content-type": "text/html", "cache-control": "no-store" } });
  },
});
const profile = mkdtempSync(path.join(tmpdir(), "at-rest-"));
const child = Bun.spawn([chrome, `--user-data-dir=${profile}`, "--profile-directory=Default", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "--headless=new", "--remote-debugging-port=0", `http://127.0.0.1:${server.port}/?q=${marks.history}`], { stdio: ["ignore", "ignore", "ignore"], env: process.env });
await Promise.race([done.promise, Bun.sleep(30_000).then(() => Promise.reject(new Error("the page did not finish")))]);
await Bun.sleep(35_000);
child.kill();
await Promise.race([child.exited, Bun.sleep(10_000)]);
const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(folder, entry.name)) : entry.isFile() ? [path.join(folder, entry.name)] : []));
const found = Object.fromEntries(Object.keys(marks).map((name) => [name, [] as string[]]));
for (const file of files(profile)) {
  if (statSync(file).size > 200_000_000) continue;
  const bytes = (() => { try { return readFileSync(file); } catch { return Buffer.alloc(0); } })();
  for (const [name, mark] of Object.entries(marks)) if (bytes.includes(mark) || bytes.includes(Buffer.from(mark, "utf16le"))) found[name]?.push(path.relative(profile, file));
}
console.log(JSON.stringify({ system: process.platform, plain: found }, null, 1));
server.stop(true);
process.exit(0);
