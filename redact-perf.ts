import { Effect } from "effect";
import { establish, memoryCustodian, redact } from "./packages/core/redact.ts";
const comparison = await Effect.runPromise(establish(["a"], [memoryCustodian("a", [{ value: "Canary789-first", identified: true }, { value: "s%3Aother.canary%2B1", identified: true }])]));
if (comparison._tag !== "Established") throw new Error("not established");
const row = { id: 12345, name: "Ann Example", text: "An ordinary message with a link https://example.test/a?b=1&c=2", at: "2026-12-23T06:00:00Z" };
const fill = (part: string) => (size: number) => part.repeat(Math.ceil(size / part.length));
const inputs: Record<string, (size: number) => string> = {
  "JSON text of rows": (size) => JSON.stringify(Array.from({ length: Math.ceil(size / 150) }, () => row)),
  "the same rows, cut": (size) => JSON.stringify(Array.from({ length: Math.ceil(size / 150) }, () => row)).slice(0, -5),
  "one JSON object per line": fill(`${JSON.stringify(row)}\n`),
  "prose": fill("An ordinary sentence about a session, a token and a password. "),
  "HTML": fill('<div class="a">Text &amp; more <a href="/x?y=1&amp;z=2">link</a></div>\n'),
  "Base64": fill("QWxsIG9yZGluYXJ5IGJ5dGVz"),
  "backslashes": fill("\\"),
  "?token=a ": fill("?token=a "),
  "a.": fill("a."),
  "opening brackets": fill("[\n"),
  "quotes": fill('"'),
  "&quot;": fill("&quot;"),
  "<input ": fill("<input "),
  "://a:": fill("://a:"),
  "name=\"": fill('content-disposition: form-data; name='),
  "eyJ-": fill("eyJ-"),
  "lines, each indented deeper": (size) => Array.from({ length: Math.floor(Math.sqrt(2 * size)) }, (_, depth) => `${" ".repeat(depth)}session:`).join("\n"),
  "Basic of colons": (size) => `Basic ${Buffer.from(`\u00fc${":".repeat(Math.floor(size * 0.75))}\u0001`, "latin1").toString("base64")}`,
  "folded headers": fill("Cookie: a=b;\r\n c=d\r\nHost: example.test\r\n"),
};
for (const [name, input] of Object.entries(inputs)) {
  const times: Array<number> = [];
  for (const megabytes of [0.5, 1, 2, 4]) {
    const text = input(megabytes * 1e6);
    const before = process.cpuUsage();
    await Effect.runPromise(redact(text, comparison, ["x-extra"]));
    const { user, system } = process.cpuUsage(before);
    times.push(Math.round((user + system) / 1000));
    if ((times.at(-1) ?? 0) > 8000) break;
  }
  console.log(`PERF ${name}: ${times.join(" / ")} ms`);
}
