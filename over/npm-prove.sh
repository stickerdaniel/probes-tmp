set -uo pipefail
base=${1:?}; out=$base/out; bun=${BUN:-bun}; W=$base/consumers
for unit in contracts format protocol bridge-sdk; do (
  c=$W/$unit; rm -rf "$c"; mkdir -p "$c"; cd "$c"
  "$bun" -e '
  const [out, unit] = process.argv.slice(1); const v = "0.0.0"; const tar = (u) => `file:${out}/ownmcp.dev-${u}-${v}.tgz`;
  const own = Object.fromEntries(["contracts", "format", "protocol", "bridge-sdk"].map((u) => [`@ownmcp.dev/${u}`, tar(u)]));
  await Bun.write("package.json", JSON.stringify({ name: "consumer", private: true, type: "module", dependencies: { [`@ownmcp.dev/${unit}`]: tar(unit), typescript: "6.0.3" }, overrides: own }));
  const { exports } = await Bun.file(`${out}/${unit}/package.json`).json();
  const all = Object.keys(exports).map((e, i) => `import * as e${i} from "@ownmcp.dev/${unit}${e.slice(1)}";`);
  await Bun.write("main.ts", all.join("\n") + `\nconst all: readonly object[] = [${all.map((_, i) => `e${i}`).join(", ")}];\nif (all.some((one) => typeof one !== "object")) throw new Error("no module");\n`);
  await Bun.write("main.mjs", all.join("\n") + `\nconsole.log([${all.map((_, i) => `e${i}`).join(", ")}].map((m) => Object.keys(m).length).join(" "));\n`);
  await Bun.write("tsconfig.json", "{}");
  ' "$out" "$unit"
  "$bun" install --ignore-scripts > install.txt 2>&1 || tail -3 install.txt
  echo "$unit node: $(node main.mjs 2>&1 | tail -1 | cut -c1-200)"
  echo "$unit bun:  $("$bun" main.mjs 2>&1 | tail -1 | cut -c1-200)"
  for m in "nodenext nodenext" "preserve bundler"; do set -- $m
    told=$("$bun" ./node_modules/typescript/lib/tsc.js --ignoreConfig --noEmit --strict --skipLibCheck false --target esnext --module $1 --moduleResolution $2 main.ts 2>&1); echo "$unit tsc $1/$2: exit $? $(grep -c 'error TS' <<< "$told") errors, own $(grep -c '^node_modules/@ownmcp' <<< "$told")"; grep 'error TS' <<< "$told" | head -3 | cut -c1-220
  done
) & done; wait
