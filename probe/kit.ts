import { cpus } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

setTimeout(() => { console.log("# stopped by the deadline of the script"); process.exit(3); }, Number(process.env.WITHIN ?? 200) * 1000);

const repo = process.env.REPO;
if (repo === undefined) throw new Error("REPO names the product checkout");
const last = Number(process.env.LAST ?? 12);
const at = (file: string) => pathToFileURL(path.join(repo, "packages/browser", file)).href;

if (last !== 1)
  Bun.plugin({
    name: "longer last answer",
    setup: (build) =>
      build.onLoad({ filter: /authoring[\\/]recorder\.ts$/ }, async ({ path: file }) => {
        const text = await Bun.file(file).text();
        const parts = text.split("const lastAnswer = Duration.seconds(1);");
        if (parts.length !== 2) throw new Error("the line of lastAnswer moved");
        return { contents: parts.join(`const lastAnswer = Duration.seconds(${last});`), loader: "ts" };
      }),
  });

export const limit = last * 1000;
export const effect: any = await import(at("node_modules/effect/dist/index.js"));
export const chrome: any = await import(at("test/chrome.ts"));
export const recorder: any = await import(at("authoring/recorder.ts"));
export const listener: any = await import(at("authoring/listener.ts"));
export const redact: any = await import(pathToFileURL(path.join(repo, "packages/core/redact.ts")).href);

export const cores = cpus().length;
export const burning = (perCore: number, seconds: number) => {
  const until = Date.now() + seconds * 1000;
  const all = Array.from({ length: perCore * cores }, () => Bun.spawn([process.execPath, path.join(import.meta.dir, "burn.ts"), String(until)], { stdout: "ignore", stderr: "ignore" }));
  return () => all.filter((one) => one.exitCode === null && (one.kill(), true)).length;
};
export const quantile = (sorted: ReadonlyArray<number>, q: number) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
