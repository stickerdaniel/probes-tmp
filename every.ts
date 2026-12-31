import fs from "node:fs";
const file = "apps/engine/test/installed-update.ts";
const text = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const row = '    await calledMeanwhile(target, feed, packaged, "in every app");\n';
const from = text.indexOf("    await click(target, feed, false);");
const last = text.indexOf("  });", text.indexOf("    await nothingOfThePerson(feed);", text.indexOf(row)));
if (from < 0 || !text.includes(row) || last < 0) throw new Error("The rows are not where they were.");
const rounds = `    for (let round = 1; round <= ${process.env["ROUNDS"] ?? 8}; round += 1) {
      console.log(\`ROUND \${round}\`);
  ${row}      const clicked = new Set(lines().filter(({ kind, text }) => kind === "state" && JSON.parse(text).update.kind === "installing").map(({ pid }) => pid));
      console.log(\`CLICKED \${clicked.size} \${JSON.stringify([...clicked])} VERSIONS \${JSON.stringify(versionsOf())}\`);
    }
`;
fs.writeFileSync(file, text.slice(0, from) + rounds + text.slice(last));
