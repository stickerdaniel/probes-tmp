import fs from "node:fs";
const file = "apps/engine/test/installed-update.ts";
const text = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const from = text.indexOf("    await click(target, feed, false);");
const to = text.indexOf("    await nothingOfThePerson(feed);\n  });", from);
if (from < 0 || to < 0) throw new Error("The rows are not where they were.");
const watch = `
const clock = () => new Date().toISOString().slice(11, 23);
const watched = (target: Target) => {
  let read = 0;
  let last = "";
  const folder = path.dirname(target.shell);
  const listed = (dir: string) => {
    try {
      return fs.readdirSync(dir).map((name) => \`\${name}:\${fs.statSync(path.join(dir, name)).size}\`);
    } catch (error) {
      return [String((error as { code?: string }).code)];
    }
  };
  const look = () => {
    const all = lines();
    if (all.length < read) read = 0;
    for (const { pid, kind, text } of all.slice(read)) console.log(\`TIMELINE \${clock()} \${pid} \${kind} \${text}\`);
    read = all.length;
    const now = JSON.stringify({ program: listed(folder), fresh: listed(path.join(folder, "ownmcp-new")), update: listed(updateFolder(target)) });
    if (now !== last) console.log(\`FOLDER \${clock()} \${now}\`);
    last = now;
  };
  const timer = setInterval(look, 100);
  return () => clearInterval(timer);
};
const hashed = (target: Target, when: string) => {
  const folder = path.dirname(target.shell);
  const of = (name: string) => \`\${name}=\${new Bun.CryptoHasher("sha256").update(fs.readFileSync(path.join(folder, name))).digest("hex").slice(0, 10)}\`;
  console.log(\`FILES \${when} \${fs.readdirSync(folder).filter((name) => /^(ownmcp|icudt)/u.test(name) && fs.statSync(path.join(folder, name)).isFile()).map(of).join(" ")}\`);
};
`;
const rounds = `    await again(target);
    hashed(target, "of the old version");
    for (let round = 1; round <= Number(process.env["ROUNDS"] ?? "3"); round += 1) {
      console.log(\`ROUND \${round}\`);
      const stop = watched(target);
      await calledMeanwhile(target, feed);
      stop();
      hashed(target, "after");
    }
`;
const click = '    await reaches("The click", () => states(pressing.pid).some(({ kind }) => kind === "installing"));\n';
if (text.split(click).length !== 2) throw new Error("The click is not where it was.");
const once = '    fs.writeFileSync(path.join(drill, "request.json"), JSON.stringify({ from: installed, press: null }));\n';
const changed = (text.slice(0, from) + rounds + text.slice(to)).replace(click, () => click + once);
fs.writeFileSync(file, changed.replace("if (import.meta.main)", `${watch}\nif (import.meta.main)`));
