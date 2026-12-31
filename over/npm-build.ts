import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const [from, to, ...units] = process.argv.slice(2) as [string, string, ...string[]];
const [repository, out] = [path.resolve(from), path.resolve(to)];
const ts = (await import(Bun.resolveSync("typescript", repository))).default;
const lines = (file: string) => readFile(file, "utf8").then(JSON.parse);
const version = async (unit: string) => (await lines(path.join(repository, "packages", unit, "package.json"))).version;

const build = async (unit: string) => {
  const started = performance.now();
  const root = path.join(repository, "packages", unit);
  const stage = path.join(out, unit);
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  const manifest = await lines(path.join(root, "package.json"));
  const entries = Object.entries(manifest.exports) as [string, string][];
  const base = ts.getParsedCommandLineOfConfigFile(path.join(repository, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic() {} }).options;
  const options = {
    ...base,
    noEmit: false,
    declaration: true,
    declarationMap: true,
    sourceMap: true,
    allowImportingTsExtensions: false,
    rewriteRelativeImportExtensions: true,
    rootDir: root,
    outDir: path.join(stage, "dist"),
    plugins: [],
  };
  const program = ts.createProgram(entries.map(([, file]) => path.join(root, file)), options);
  const { diagnostics } = program.emit();
  const errors = [...ts.getPreEmitDiagnostics(program), ...diagnostics];
  if (errors.length > 0) throw new Error(ts.formatDiagnostics(errors.slice(0, 5), { getCanonicalFileName: (f: string) => f, getCurrentDirectory: () => root, getNewLine: () => "\n" }));
  const sources = program.getSourceFiles().map((file: { fileName: string }) => path.resolve(file.fileName)).filter((file: string) => file.startsWith(`${root}${path.sep}`) && !file.includes("node_modules"));
  for (const file of sources) await cp(file, path.join(stage, "src", path.relative(root, file)));
  for (const file of await readdir(root)) {
    if (/^(?:LICENSE|NOTICE.*|README.*)$/u.test(file)) await cp(path.join(root, file), path.join(stage, file));
    if (/\.schema\.json$/u.test(file)) await cp(path.join(root, file), path.join(stage, "dist", file));
  }
  for (const file of (await readdir(path.join(stage, "dist"), { recursive: true })).filter((name) => name.endsWith(".map"))) {
    const at = path.join(stage, "dist", file);
    const map = await lines(at);
    map.sources = map.sources.map((source: string) => {
      const absolute = path.resolve(path.dirname(path.join(stage, "dist", file)), source);
      const inside = path.relative(root, absolute);
      return path.relative(path.dirname(at), path.join(stage, "src", inside)).split(path.sep).join("/");
    });
    await writeFile(at, JSON.stringify(map));
  }
  const built = (file: string, extension: string) => `./dist/${file.replace(/^\.\//u, "").replace(/\.ts$/u, extension)}`;
  const { private: _, scripts: __, devDependencies: ___, ...kept } = manifest;
  const dependencies = Object.fromEntries(
    await Promise.all(Object.entries(manifest.dependencies ?? {}).map(async ([name, range]) => [name, String(range).startsWith("workspace:") ? await version(name.split("/")[1] ?? "") : range])),
  );
  const published = { ...kept, files: ["dist", "src"], exports: Object.fromEntries(entries.map(([entry, file]) => [entry, { types: built(file, ".d.ts"), default: built(file, ".js") }])), dependencies };
  await writeFile(path.join(stage, "package.json"), `${JSON.stringify(published, null, 2)}\n`);
  const pack = Bun.spawnSync([process.execPath, "pm", "pack", "--quiet", "--ignore-scripts", "--destination", out], { cwd: stage });
  if (pack.exitCode !== 0) throw new Error(pack.stderr.toString());
  const tarball = path.join(out, path.basename(pack.stdout.toString().trim()));
  const bytes = await readFile(tarball);
  console.log(`${manifest.name}: ${entries.length} entries, ${sources.length} sources, ${bytes.length} bytes, sha256 ${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}, ${Math.round(performance.now() - started)} ms`);
};

for (const unit of units) await build(unit);
