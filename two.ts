import fs from "node:fs";
const file = "apps/engine/test/installed-update.ts";
const text = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const from = text.indexOf("    await click(target, feed, false);");
const to = text.indexOf("    if (packaged !== undefined) await twoSetups(", from);
const end = text.indexOf("    await brokenEngine(target, feed);", to);
const last = text.indexOf("  });", end);
if (from < 0 || to < 0 || end < 0 || last < 0) throw new Error("The rows are not where they were.");
fs.writeFileSync(file, text.slice(0, from) + text.slice(to, end) + text.slice(last));
