import { readFileSync } from "node:fs";
import path from "node:path";

const [source = "", id = ""] = process.argv.slice(2);
const { buildPreview, buildIdIn } = await import(path.join(source, "apps/engine/preview.ts"));
const outfile = path.join(source, "apps/engine/dist/ownmcp-engine.exe");
await buildPreview(path.join(source, "fixtures/site/recipe"), outfile, id);
const found = buildIdIn(readFileSync(outfile));
if (found !== id) throw new Error(`The engine has the build id ${found}, and the package needs ${id}.`);
console.log(`${outfile} has the build id ${found}`);
