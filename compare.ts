import { Effect } from "effect";
import * as older from "./packages/core/redact-old.ts";
import * as newer from "./packages/core/redact.ts";

type Json = Parameters<typeof newer.redact>[0];
const secret = "Canary789-first";
const other = "Canary456-other";
const versionOf = async (version: typeof newer) => {
  const comparison = async (values: ReadonlyArray<string>) => {
    const made = await Effect.runPromise(version.establish(["a"], [version.memoryCustodian("a", values.map((value) => ({ value, identified: true })))]));
    if (made._tag !== "Established") throw new Error("not established");
    return made;
  };
  const sets = [await comparison([]), await comparison([secret, other])];
  return (value: Json, set: number, names: ReadonlyArray<string>) => Effect.runPromise(version.redact(value, sets[set] ?? sets[0]!, names));
};
const old = await versionOf(older as unknown as typeof newer);
const fresh = await versionOf(newer);

const written: ReadonlyArray<Json> = await Bun.file("compare-inputs.json").json();
const [seed = 1, count = 15000] = process.argv.slice(2).map(Number);
let state = seed * 2654435761;
const random = (limit: number) => {
  state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) | 0;
  return ((state ^ (state >>> 13)) >>> 0) % limit;
};
const texts = written.map((value) => (typeof value === "string" ? value : JSON.stringify(value))).filter((text) => text.length < 2000);
const pieces = [...new Set(texts.flatMap((text) => text.split(/(?<=[\s"'{}[\](),:;=&?#\\])|(?=[\s"'{}[\](),:;=&?#\\])/u)))];
const glue = ["'", '"', "\\\"", "`", ":", ": ", "=", " = ", "=>", " => ", ",", ", ", ";", "&", "?", "#", "[", "]", "{", "}", "(", ")", "\n", "\r\n", "\n  ", "\n    ", " ", "\t", "\\n", "\\", "%3D", "%22", "&quot;", "/", "//", "@"];
const names = ["password", "cookie", "Cookie", "set-cookie", "token", "session", "secret", "authorization", "name", "key", "value", "state", "code", "grant_type", "headers", "field", "x-api-key", "csrfToken", "user[password]"];
const values = ["hunter2", "sid=abcdefgh", "0123456789abcdef", "abc", secret, other, "two words", "1234", "Bearer abcdefgh", "Basic dXNlcjpwYXNz"];
const pick = <A>(from: ReadonlyArray<A>) => from[random(from.length)]!;
const lined = () =>
  Array.from({ length: 2 + random(5) }, () => `${" ".repeat(pick([0, 0, 2, 2, 4, 6]))}${pick(["", "", "- ", "'", '"', "> "])}${pick([...names, ...names, "host", "at read (a.ts:3)"])}${pick([": ", ": ", ":", "=", " = ", "", ": '", ': "'])}${pick([...values, "", "{", "a=b;"])}${pick(["", "", "", "'", '"', ",", ";"])}`).join(pick(["\n", "\n", "\r\n"]));
const mixed = () => {
  if (random(3) === 0) return lined();
  if (random(3) === 0) {
    const text = pick(texts);
    const [at, end] = [random(text.length + 1), random(text.length + 1)].toSorted((left, right) => left - right);
    const kind = random(4);
    if (kind === 0) return text.slice(0, end);
    if (kind === 1) return text.slice(0, at) + pick(glue) + text.slice(at);
    if (kind === 2) return text.slice(0, at) + text.slice(at + 1);
    return `${text}${pick(glue)}${pick(texts)}`;
  }
  return Array.from({ length: 2 + random(9) }, () => [() => pick(glue), () => pick(names), () => pick(values), () => pick(pieces), () => `${pick(names)}${pick(glue)}${pick(["", "'", '"'])}${pick(values)}${pick(["", "'", '"'])}${pick(glue)}`][random(5)]!()).join("");
};
const shown = (copy: Json) => (typeof copy === "string" ? copy : JSON.stringify(copy)).replace(/\[redacted:[a-z]+(?::\d+)?\]/gu, "\u0000");
const kept = (copy: Json) => shown(copy).replace(/[^\p{L}\p{N}]/gu, "");
const within = (part: string, whole: string) => {
  let at = 0;
  for (const character of whole) if (part[at] === character) at += 1;
  return at === part.length;
};
const exceptions = new Map<string, { readonly value: string; readonly old: string; readonly new: string; count: number }>();
let [compared, more] = [0, 0];
const check = async (value: Json, set: number, extra: ReadonlyArray<string>) => {
  const [before, after] = [await old(value, set, extra), await fresh(value, set, extra)];
  compared += 1;
  const [left, right] = [kept(before), kept(after)];
  if (left === right) return;
  if (within(right, left)) { more += 1; return; }
  const key = JSON.stringify(value);
  const known = exceptions.get(key);
  if (known === undefined) exceptions.set(key, { value: key, old: JSON.stringify(before), new: JSON.stringify(after), count: 1 });
  else known.count += 1;
};
for (const value of written) for (const set of [0, 1]) for (const extra of [[], ["x-extra", "value"]]) await check(value, set, extra);
const fixed = compared;
for (let index = 0; index < count; index += 1) await check(mixed(), random(2), random(4) === 0 ? ["x-extra", "value"] : []);
for (const { value, old: before, new: after } of [...exceptions.values()].toSorted((left, right) => left.value.length - right.value.length).slice(0, 40)) console.log(`COMPARE exception\n  in  ${value.slice(0, 400)}\n  old ${before.slice(0, 400)}\n  new ${after.slice(0, 400)}`);
console.log(`COMPARE seed ${seed}: ${written.length} inputs of the tests and reports in ${fixed} runs, ${compared - fixed} mixes, ${more} with more masked, ${exceptions.size} exceptions`);
process.exit(exceptions.size === 0 ? 0 : 1);
