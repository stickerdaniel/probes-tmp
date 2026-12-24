import path from "node:path";
import { pathToFileURL } from "node:url";
import { asItIs, everything, inTheApp, shadow, single, type Variant } from "./variants.ts";

const [app = ".", system = "linux"] = process.argv.slice(2);
const here = import.meta.dir;
const inApp = (file: string) => pathToFileURL(path.resolve(app, file)).href;
const playwright = await import(inApp("node_modules/@playwright/test/index.mjs"));
const { bundled } = await import(inApp("e2e/fixture.ts"));
const ipc: string = await bundled(new URL(inApp("e2e/ipc.ts")));
const page = await Bun.file(path.join(here, "page.js")).text();
const userAgent = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)";

const account = "/accounts/linkedin-1";
const limit = Number(process.env["ROUNDS"] ?? 100);

type Options = { readonly rounds: number; readonly variants: ReadonlyArray<Variant>; readonly more?: number };
type Row = { readonly name: string; readonly rest: number; readonly text: number; readonly layout: number; readonly first: number; readonly second: number; readonly gap: number };

const capped = (options: Options): Options => ({ ...options, rounds: Math.min(options.rounds, limit), more: Math.min(options.more ?? 0, limit) });

const median = (values: ReadonlyArray<number>) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? NaN;

export const print = (title: string, { rows, menus, density, size, visible }: { rows: ReadonlyArray<Row>; menus: ReadonlyArray<{ shown?: number; drawn?: number; error?: string }>; density: number; size: ReadonlyArray<number>; visible: string }) => {
  console.log(`TABLE ${title} | ${size.join("x")} density ${density} ${visible}`);
  const names = [...new Set(rows.map((row) => row.name))];
  const cell = (values: ReadonlyArray<number>) => `${median(values).toFixed(0)}/${Math.max(...values).toFixed(0)}`.padStart(10);
  if (names.length > 0) console.log(`TABLE   ${"variant".padEnd(34)}   n       rest       text     layout  1st frame  2nd frame  block`);
  for (const name of names) {
    const own = rows.filter((row) => row.name === name);
    console.log(`TABLE   ${name.padEnd(34)} ${String(own.length).padStart(3)} ${cell(own.map((row) => row.rest))} ${cell(own.map((row) => row.text))} ${cell(own.map((row) => row.layout))} ${cell(own.map((row) => row.first))} ${cell(own.map((row) => row.second))} ${cell(own.map((row) => row.gap))}`);
  }
  const good = menus.flatMap(({ shown, drawn }) => (shown === undefined || drawn === undefined ? [] : [{ shown, drawn }]));
  if (good.length > 0) console.log(`TABLE   click on More: ${good.length} times, there ${cell(good.map((one) => one.shown))}, drawn ${cell(good.map((one) => one.drawn))}`);
  for (const { error } of menus) if (error !== undefined) console.log(`TABLE   menu: ${error}`);
};

const measure = async (browserName: "webkit" | "chromium", location: string, width: number, deviceScaleFactor: number, options: Options) => {
  const browser = await playwright[browserName].launch();
  try {
    const context = await browser.newContext({ viewport: { width, height: 720 }, deviceScaleFactor, userAgent });
    await context.addInitScript({ content: ipc });
    await context.addInitScript({ content: page });
    const tab = await context.newPage();
    await tab.goto(`http://localhost:4173${location}`);
    const result = await tab.evaluate((options: Options) => (window as unknown as { steps: (options: Options) => Promise<Parameters<typeof print>[1]> }).steps(options), capped(options));
    print(`Playwright ${browserName} ${browser.version()} ${location === "/floor.html" ? "almost empty page" : "the page"}`, result);
    return result.rows;
  } catch (error) {
    console.log(`TABLE Playwright ${browserName} ${location} ${width} ${deviceScaleFactor} failed: ${String(error).split("\n")[0]}`);
    return [];
  } finally {
    await browser.close();
  }
};


const floor = "/floor.html";
const save = (name: string, options: Options) =>
  Bun.write(path.join(here, `${name}.start.js`), `addEventListener("load", () => window.steps(${JSON.stringify(capped(options))}).then((result) => (document.title = "STEPS " + JSON.stringify(result)), (error) => (document.title = "STEPS " + JSON.stringify({ error: String(error) }))));`);

if (system === "files") {
  await Bun.write(path.join(here, "ipc.js"), ipc);
  await save("page", { rounds: 10, variants: inTheApp, more: 10 });
  await save("floor", { rounds: 15, variants: [asItIs] });
} else if (system === "read") {
  for (const line of (await Bun.stdin.text()).split("\n")) {
    const at = line.indexOf("STEPS {");
    if (at < 0) {
      if (line.trim() !== "") console.log(`TABLE   ${line.slice(0, 200)}`);
      continue;
    }
    const result = JSON.parse(line.slice(at + 6));
    if ("error" in result) console.log(`TABLE system engine failed: ${result.error}`);
    else print(`system engine ${line.slice(0, at)} ${result.agent}`, result);
  }
} else if (system === "mac") {
  await measure("webkit", floor, 1120, 2, { rounds: 20, variants: [asItIs] });
  await measure("webkit", account, 1120, 2, { rounds: 20, variants: [asItIs, everything, ...single.filter(({ name }) => name === "no shadows")], more: 20 });
  await measure("webkit", account, 1120, 1, { rounds: 10, variants: [asItIs] });
} else {
  await measure("webkit", floor, 1120, 2, { rounds: 10, variants: [asItIs] });
  await measure("webkit", floor, 1120, 1, { rounds: 10, variants: [asItIs] });
  const rows = await measure("webkit", account, 1120, 2, { rounds: 8, variants: [asItIs, everything, ...single, ...shadow] });
  await measure("webkit", account, 1120, 1, { rounds: 8, variants: inTheApp, more: 10 });
  for (const width of [600, 1680]) await measure("webkit", account, width, 2, { rounds: 10, variants: [asItIs] });
  for (const density of [1, 2]) await measure("chromium", account, 1120, density, { rounds: 10, variants: [asItIs] });
  const time = (name: string) => median(rows.filter((row) => row.name === name).map((row) => row.second));
  const best = [...single].sort((left, right) => time(left.name) - time(right.name)).slice(0, 3);
  const pairs = best.flatMap((left, index) => best.slice(index + 1).map((right): Variant => ({ name: `${left.name}, ${right.name}`, css: `${left.css}\n${right.css}` })));
  await measure("webkit", account, 1120, 2, { rounds: 5, variants: [asItIs, ...pairs] });
}
