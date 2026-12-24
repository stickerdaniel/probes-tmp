import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? ".");
const source = path.join(root, "apps", "engine", "src");
for (const name of ["front-trace.ts", "front-files.ts"]) fs.copyFileSync(path.join(import.meta.dir, name), path.join(source, name));

const folders = ["apps/engine/src", "packages/browser", "packages/mirror", "packages/icu"];
const skipped = /\.test\.ts$|linux|probe-|front-|[\\/](?:test|node_modules|build)[\\/]/;
const changed: Array<string> = [];

for (const folder of folders)
  for (const entry of fs.readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" })) {
    const file = path.join(root, folder, entry);
    if (!file.endsWith(".ts") || skipped.test(path.join(folder, entry))) continue;
    if (folder === "packages/icu" && entry !== "index.ts") continue;
    const from = path.relative(path.dirname(file), source).replaceAll("\\", "/") || ".";
    const place = from.startsWith(".") ? from : `./${from}`;
    const text = fs.readFileSync(file, "utf8");
    const next = text
      .replace(/^import (\{[^}\n]*\}|fs) from "node:fs";/m, (_, names: string) => {
        const types = [...names.matchAll(/type (\w+)/g)].map(([, name]) => name);
        const values = names.replaceAll(/,?\s*type \w+/g, "").replace(/^\{,/, "{");
        return `${types.length === 0 ? "" : `import type { ${types.join(", ")} } from "node:fs"; `}import ${values} from "${place}/front-files.ts";`;
      })
      .replace(/^import \{([^}\n]*)\bdlopen, ([^}\n]*)\} from "bun:ffi";/m, (_, left: string, right: string) => `import {${left}${right}} from "bun:ffi"; import { dlopen } from "${place}/front-trace.ts";`);
    if (next === text) continue;
    fs.writeFileSync(file, next);
    changed.push(path.join(folder, entry));
  }

const replaced = (file: string, old: string, next: string) => {
  const place = path.join(root, file);
  const written = fs.readFileSync(place, "utf8");
  const text = written.replaceAll("\r\n", "\n");
  if (text.split(old).length !== 2) throw new Error(`${file} holds ${JSON.stringify(old)} ${text.split(old).length - 1} times.`);
  fs.writeFileSync(place, text.replace(old, () => next));
  changed.push(file);
};

replaced("packages/sqlcipher/index.ts", "  process.dlopen(module, file);\n  const native = module.exports as Native;", '  traced("dlopen sqlcipher", () => process.dlopen(module, file))();\n  const native = tracedAll("sqlcipher", module.exports) as Native;');
replaced("packages/sqlcipher/index.ts", "export const loadCarrier", 'import { traced, tracedAll } from "../../apps/engine/src/front-trace.ts";\n\nexport const loadCarrier');
replaced("apps/engine/src/main.ts", 'import { runEngine } from "./engine.ts";', 'import { mode } from "./front-trace.ts";\nimport { runEngine } from "./engine.ts";');
replaced("apps/engine/src/main.ts", "await runEngine(productToolbox);", 'if (mode?.user32 === true) await import("@ownmcp/browser/windows");\n\nawait runEngine(productToolbox);');
console.log(changed.join("\n"));
