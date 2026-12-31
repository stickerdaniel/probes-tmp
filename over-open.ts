import fs from "node:fs";
const file = "apps/engine/test/installed-update.ts";
const text = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const from = text.indexOf("    await click(target, feed, false);");
const last = text.indexOf("  });", text.indexOf("    await nothingOfThePerson(feed);", from));
if (from < 0 || last < 0) throw new Error("The rows are not where they were.");
const rows = `    if (packaged === undefined) throw new Error("No packages");
    const whole = await read(newer);
    for (const given of (process.env["SETUPS"] ?? "").split(",")) {
      const [folder = "", times = "1"] = given.split("*");
      const inside = fs.existsSync(path.join(folder, "nsis")) ? path.join(folder, "nsis") : folder;
      const setup = path.join(inside, fs.readdirSync(inside).find((name) => name.endsWith("-setup.exe")) ?? "");
      for (let round = 1; round <= Number(times); round += 1)
        for (const closes of [true, false]) {
          console.log(\`SETUP OF \${path.basename(folder)} round \${round} closes \${closes}\`);
          await overOpenApp(target, { ...whole, setup }, feed, packaged, closes);
        }
    }
`;
fs.writeFileSync(file, text.slice(0, from) + rows + text.slice(last));
