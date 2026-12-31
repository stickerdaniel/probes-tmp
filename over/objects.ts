import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";

const [icu, out, ...folders] = process.argv.slice(2) as [string, string, ...string[]];
const { compilerOf, readManifest } = await import(path.join(icu, "build.ts"));
const manifest = await readManifest(icu);
const clang = compilerOf();
const digest = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 16);
const symbols = ["ownmcp_icu_graphemes", "ownmcp_icu_init", "ownmcp_icu_nfc", "ownmcp_icu_versions"];
void symbols;

const run = async (command: string[], cwd: string) => {
  const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe" });
  const [text, errors, code] = await Promise.all([child.stdout.text(), child.stderr.text(), child.exited]);
  if (code !== 0) throw new Error(`${code}: ${errors.slice(0, 600)}`);
  return text;
};

type Way = (root: string, source: string) => { source: string; include: string; cwd: string; more: string[] };
const ways: { [name: string]: Way } = {
  today: (root, source) => ({ source: path.join(root, source), include: path.join(root, "upstream", "common"), cwd: out, more: [] }),
  relative: (root, source) => ({ source, include: "upstream/common", cwd: root, more: [] }),
};

const build = async (way: string, root: string, work: string) => {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const queue = manifest.sources.map((source: string, index: number) => [source, path.join(work, `${String(index).padStart(3, "0")}.o`)] as const);
  const objects = queue.map(([, object]: readonly [string, string]) => object);
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      const [source, object] = next;
      const { source: given, include, cwd, more } = (ways[way] as Way)(root, source);
      await run([clang, "-O2", "-fms-runtime-lib=static", `-ffile-prefix-map=${root}=.`, `-ffile-prefix-map=${work}=.`, ...manifest.defines, "-I", include, ...(source.endsWith(".cpp") ? ["-std=c++17"] : []), ...more, "-c", given, "-o", object], cwd);
    }
  }));
  const library = path.join(work, "ownmcp-icu.dll");
  await run([clang, "-shared", "-fms-runtime-lib=static", "-o", library, ...objects, "-ladvapi32", "-Wl,/Brepro"], work);
  return library;
};

const roots = folders.map((folder) => {
  const root = path.join(folder, "packages", "icu");
  const copy = (from: string, to: string) => {
    mkdirSync(to, { recursive: true });
    for (const entry of readdirSync(from, { withFileTypes: true })) if (entry.isDirectory()) copy(path.join(from, entry.name), path.join(to, entry.name)); else copyFileSync(path.join(from, entry.name), path.join(to, entry.name));
  };
  if (path.resolve(root) !== path.resolve(icu)) for (const name of ["native", "upstream"]) copy(path.join(icu, name), path.join(root, name));
  return root;
});

const strings = (file: string) => new Set(readFileSync(file).toString("latin1").match(/[\x20-\x7e]{5,}/gu) ?? []);
for (const way of Object.keys(ways)) {
  const works: string[] = [];
  for (const [at, root] of roots.entries()) {
    const work = path.join(out, `${way}-${at}`);
    works.push(work);
    const library = await build(way, root, work);
    console.log(`LIBRARY ${way} ${root}: ${createHash("sha256").update(readFileSync(library)).digest("hex")}`);
  }
  const [first = "", second = ""] = works;
  const other = manifest.sources.flatMap((source: string, index: number) => {
    const name = `${String(index).padStart(3, "0")}.o`;
    return digest(path.join(first, name)) === digest(path.join(second, name)) ? [] : [{ source, name }];
  });
  console.log(`OBJECTS ${way}: ${other.length} of ${manifest.sources.length} differ: ${other.map(({ source }: { source: string }) => path.basename(source)).join(" ")}`);
  for (const { source, name } of other.slice(0, 4)) {
    const [a, b] = [strings(path.join(first, name)), strings(path.join(second, name))];
    console.log(`ONLY IN FIRST ${source}: ${[...a].filter((one) => !b.has(one)).slice(0, 6).join(" | ").slice(0, 500)}`);
    console.log(`ONLY IN SECOND ${source}: ${[...b].filter((one) => !a.has(one)).slice(0, 6).join(" | ").slice(0, 500)}`);
  }
}
writeFileSync(path.join(out, "done"), "");
