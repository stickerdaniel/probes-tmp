const file = process.argv.at(-1) ?? "";
const text = await Bun.file(file).text();
const start = performance.now();
const rules = text.split("\n").map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("//"));
const labels = new Set<string>();
const above = new Set<string>();
const wild = new Set<string>();
const own = new Set<string>();
for (const rule of rules) {
  const name = new URL(`https://${rule.replace(/^(?:\*\.|!)/u, "")}`).hostname;
  if (rule.startsWith("*.")) wild.add(name);
  if (rule.startsWith("!")) { own.add(name); continue; }
  labels.add(name);
  for (let rest = name; rest.includes("."); ) above.add((rest = rest.slice(rest.indexOf(".") + 1)));
}
const isShared = (name: string) => !own.has(name) && (labels.has(name) || above.has(name) || wild.has(name) || wild.has(name.slice(name.indexOf(".") + 1)));
const millis = Math.round(performance.now() - start);
const asked = ["com", "co.uk", "github.io", "amazonaws.com", "s3.amazonaws.com", "cloudfront.net", "googleapis.com", "storage.googleapis.com", "foo.ck", "www.ck", "city.kawasaki.jp", "kawasaki.jp", "whatsapp.net", "cdn.whatsapp.net", "line-scdn.net", "line-apps.com", "discord.gg", "files.invented.example", "xn--55qx5d.cn", "fbcdn.net", "akamaihd.net", "azurewebsites.net", "windows.net", "blob.core.windows.net", "r2.dev", "workers.dev"];
console.log(JSON.stringify({ rules: rules.length, bytes: text.length, rulesOnly: rules.join("\n").length, gzip: Bun.gzipSync(rules.join("\n")).length, millis, version: /VERSION: (\S+)/u.exec(text)?.[1], shared: asked.filter(isShared), free: asked.filter((name) => !isShared(name)) }));
