import { readFile, writeFile } from "node:fs/promises";

type Fault = readonly [string, string, string];
const workflow = (name: string) => `release/registry/workflows/${name}.yml`;
const candidate: readonly Fault[] = [
  ["a new recipe is checked by its format alone", "readState(state, checkRecipe)", "readState(state, readable)"],
  ["the last reviewed recipe is checked like a new one", "readState(previous, readable)", "readState(previous, checkRecipe)"],
  ["a served recipe is checked by its format alone", "const recipe = checkRecipe(files);", "const recipe = readable(files);"],
  ["the served digest itself does not count", "[...new Set([signInDigest(recipe), ...entry.sameId])]", "[...new Set(entry.sameId)]"],
  ["the listed digests do not count", "[...new Set([signInDigest(recipe), ...entry.sameId])]", "[signInDigest(recipe)]"],
  ["the current request counts as waiting", "new Set([signInDigest(after.recipe), ...after.entry.sameId])", "new Set(after.entry.sameId)"],
  ["a blank reason passes", "Schema.isPattern(/\\S/u)", "Schema.isPattern(/./u)"],
  ["a missing reviewed folder passes", "if (!(await stat(previousDirectory)).isDirectory())", "if (stat === undefined)"],
  ["an unreadable served file stays out of the summary", "\\nNo reviewed root vouches for the state on the host. The release was not compared with it. Find the reason before you approve.\\n", ""],
  ["the source is undefined", "source.source.repository", "Reflect.get(source, \"repository\")"],
  ["the rules skip the served recipe", "return shown === undefined ? [] : brokenRules(shown, after);", "return [];"],
  ["the rules also bind a withdrawn served version", "if (withdrawnBy({ withdrawn }, served) !== undefined) return [];", ""],
  ["a refusal is named twice", "Result.fail([...new Map(refused.map((entry) => [JSON.stringify(entry), entry])).values()])", "Result.fail(refused)"],
  ["an old reason passes for a new request", "...(repeated ? [", "...(repeated && id === \"\" ? ["],
  ["the same request needs a new reason", "accountsWait === before.source.accountsWait && signInChanges(before.recipe, after.recipe, after.entry).some(isNewRequest)", "accountsWait === before.source.accountsWait"],
  ["a changed withdrawal stays out of the summary", "...part(\"Changed withdrawals\", reworded),", ""],
  ["the declared read stays out of the summary", "...part(\"Sign-in requests that count as the same\", kept),", ""],
  ["a backtick ends the quoted text", ".replaceAll(\"`\", \"'\")", ""],
  ["an uncompared recipe stays out of the summary", "...part(\"Not compared\", uncompared),", ""],
  ["an unsigned file blocks the first release", "served !== undefined && Result.isSuccess(served) && sha256(servedBytes)", "served !== undefined && sha256(servedBytes)"],
  ["the first release cannot be repeated", " && sha256(servedBytes) !== sha256(bytesOf(state))", ""],
  ["a reviewed root may change", "root.name === name && root.text === text", "root.name === name"],
  ["a reviewed root may go", "!roots.some((root) => root.name === name && root.text === text)", "roots.some((root) => root.name === name && root.text !== text)"],
];
const signer: readonly Fault[] = [
  ["a release does not look at the served version", "if (served !== undefined && isReadable(served, root)) checkOrder(served, version);", ""],
  ["a release trusts unsigned versions", "served !== undefined && isReadable(served, root)", "served !== undefined"],
  ["a release keeps foreign files", "  await clean(tree, [root]);\n", ""],
  ["a replaced key still counts", "isReadable(served, root)) checkOrder", "reviewed.some((other) => isReadable(served, other))) checkOrder"],
  ["a release keeps what a replaced key signed", "clean(tree, [root])", "clean(tree, reviewed)"],
  ["a renewal signs for any tree", "if (!(await isWhole(tree, reviewed))) throw", "if (tree === \"\") throw"],
  ["a renewal revives an expired timestamp", "if (daysLeft(now, timestamp) <= 0) throw", "if (tree === \"\") throw"],
];
const site: readonly Fault[] = [
  ["the hash of the snapshot does not count", "timestamp.signed.meta?.[\"snapshot.json\"]?.hashes?.sha256 === sha256(snapshot.text) &&\n", ""],
  ["the signature of the snapshot does not count", "  isSigned(snapshot, \"snapshot\", root) &&\n", ""],
  ["the signature of the targets does not count", "  isSigned(snapshot, \"snapshot\", root) &&\n  isSigned(targets, \"targets\", root);", "  isSigned(snapshot, \"snapshot\", root);"],
  ["the signature of the timestamp does not count", "  isSigned(timestamp, \"timestamp\", root) &&\n", ""],
  ["an absent recipes file passes", ".includes(`${hashIn(served.targets)}.${targetName}`)", ".length > -1"],
  ["an unreviewed root passes", "root.name === name && root.text === bytes.toString(\"utf8\")", "name.endsWith(\"root.json\")"],
  ["metadata with a foreign text passes", " || text !== `${JSON.stringify({ signed, signatures: [{ keyid, sig }] }, null, 2)}\\n`", ""],
  ["the download takes what no reviewed root signed", "|| !isReadable(served, root)) throw", ") throw"],
  ["the download takes another file than the signed one", "recipes === undefined || sha256(recipes) !== hash", "recipes === undefined"],
  ["an unreadable state counts as none", "return \"unreadable\";", "return \"none\";"],
  ["the host alone counts", "if (typeof held !== \"string\" && (", "if (typeof held !== \"string\" && held.recipes.byteLength === 0 && ("],
  ["the branch alone counts", "!isOlder(held, open))) return held;", "held.recipes.byteLength > 0)) return held;"],
  ["the days left ignore the public state", "const state = open ?? held;", "const state = held;"],
  ["the days left need a public state", "const state = open ?? held;", "const state = open;"],
  ["the days left ignore the timestamp", "[state.root, state.snapshot, state.targets, state.timestamp]", "[state.root, state.snapshot, state.targets]"],
  ["an answer that ends early counts as unsigned", "response.arrayBuffer().catch(unanswered)", "response.arrayBuffer()"],
  ["news trusts a changed tree", "=> !whole || typeof held", "=> typeof held"],
  ["an older tree passes", "isOlder(held, open) ? \"The served", "isOlder(open, held) ? \"The served"],
  ["an older root passes", "if (held.root.signed.version < open.root.signed.version) return true;", ""],
  ["a later root excuses an older release", "if (!isReadable(open, held.root)) return false;", "if (held.root.signed.version > open.root.signed.version) return false;"],
  ["a replaced key holds a release up", "if (!isReadable(open, held.root)) return false;", ""],
  ["an older timestamp passes", " || (snapshots === 0 && timestamps < 0)", ""],
  ["a tree with a foreign file passes", "return outside.length === 0 && ", "return "],
  ["a tree with a foreign file beside the recipes passes", " && entries.every(isKnown)", ""],
  ["a tree with a foreign folder passes", "entry.isDirectory() ? name === \"metadata\" || name === \"targets\" : ", "entry.isDirectory() || "],
  ["a recipes file that no targets name passes", "named.has(name) && ", ""],
  ["a tree with another error page passes", " && page === notFound.text", ""],
  ["a deployment takes any tree", "if (!whole || typeof held === \"string\") return \"The served", "if (typeof held === \"string\") return \"The served"],
  ["a renewal passes without a public state", "return use === \"renew\" ? \"The public", "return use === undefined ? \"The public"],
  ["a deployment needs a public state", "return use === \"renew\" ? \"The public", "return use !== undefined ? \"The public"],
  ["the clock does not stop a build", "checkClock(current, Date.now());\n    const { newest }", "const { newest }"],
  ["the clock does not stop a renewal", "if (command === \"check-renew\") checkClock(current, Date.now());", ""],
  ["a broken later root hides the state", "    return undefined;\n  });\n  return bytes ===", "    throw error;\n  });\n  return bytes ==="],
  ["the clean tree loses the repository", "names.filter((name) => name !== \".git\")", "names"],
  ["the clean tree keeps unsigned metadata", "document.signed.version !== Number(version) || !roots.some((root) => isSigned(document, role, root))", "document.signed.version !== Number(version)"],
  ["a recipes file with other bytes passes", " && name === `${sha256(bytes)}.${targetName}`", ""],
];
const deployment: readonly Fault[] = [["a deployment skips the check", "        run: bun --no-install ownmcp/release/registry/state.ts check-deploy served \"$ADDRESS\" registry/roots \"$FIRST_ROOT\"\n", "        run: echo\n"], ["a stale build is signed", "        if: steps.newest.outputs.state == 'current'\n", ""]];
const pins: readonly Fault[] = [["the check finds its own text", "'^ *OWNMCP_SHA:'", "'OWNMCP_SHA:'"], ["a pin of a job passes", "'^ *OWNMCP_SHA:'", "'^  OWNMCP_SHA:'"], ["another pin passes", "if [ \"$pins\" != \"  OWNMCP_SHA: \\\"$OWNMCP_SHA\\\"\" ]; then", "if [ -z \"$pins\" ]; then"]];
const renewal: readonly Fault[] = [
  ["a red renewal shows no days", "    if: ${{ !cancelled() }}\n", ""],
  ["the renewal skips the public state", "        run: bun --no-install ownmcp/release/registry/state.ts check-renew served \"$ADDRESS\" registry/roots \"$FIRST_ROOT\"\n", "        run: echo\n"]];
const roots: readonly Fault[] = [
  ["a signature beside another key passes", "if (joined !== text) throw", "if (joined === \"\") throw"],
  ["a root with a key in another form is joined", "  checkForms(next);\n", ""],
  ["the first command prints no fingerprint", "    showKeys(body);\n", ""],
  ["the second command prints no fingerprint", "    showKeys(unsigned);\n", ""],
  ["the fingerprint is the one of the text", "sha256(createPublicKey(pem).export({ format: \"der\", type: \"spki\" }))", "sha256(pem)"],
];
const theft: readonly Fault[] = [["a stolen number holds the repair up", "isReadable(served, root)) checkOrder", "isReadable(served, reviewed[0] ?? root)) checkOrder"]];
const forged: readonly Fault[] = [["another first root passes", "inside !== undefined && roots[0]?.text !== inside", "inside === \"\""]];
const resigned: readonly Fault[] = [["a root counts by its bytes", "bodyOf((await rootText(read, index + 2)) ?? \"\") === bodyOf(text)", "(await rootText(read, index + 2)) === text"]];
const removed: readonly Fault[] = [["a removed root passes", "previous !== undefined && follows(text, previous.text) ? version : undefined", "undefined"], ["any root on the host blocks", "previous !== undefined && follows(text, previous.text) ? version : undefined", "version"]];
const vouched: readonly Fault[] = [["a registry that nobody vouches for counts", "if (root === undefined || !isReadable(served, root)) throw", "if (root === undefined) throw"], ["a release that the host does not show yet does not count", "!isOlder(held, open))) return held;", "held.recipes.byteLength === 0)) return held;"]];
const clock: readonly Fault[] = [["a number of a replaced key stops the build", "const root = reviewed.at(-1);\n  for (const state", "const root = reviewed.at(0);\n  for (const state"]];
const stale: readonly Fault[] = [["a release after the build does not count", "if [ \"$now\" = \"base=$BASE\" ]", "if [ -n \"$now\" ]"]];
const daily: readonly Fault[] = [
  ["a changed workflow passes", "if (template === text) return [];", "if (text !== undefined) return [];"],
  ["an extra workflow passes", "new Set([...wanted.keys(), ...held.keys()])", "new Set([...wanted.keys()])"],
  ["a name reaches the issue as it is", ".replaceAll(/[^\\w.-]/gu, \"?\")", ""],
  ["a commit beside main passes", "known.exitCode === 0 ? filesAt(repository, pin, templates) : undefined", "known.exitCode >= 0 ? filesAt(repository, pin, templates) : undefined"],
  ["the issue lists every difference", "found.slice(0, shownDifferences)", "found"],
];
const issue: readonly Fault[] = [
  ["the issue stays open", "if (open !== undefined) await patch(url, { state: \"closed\", state_reason: \"completed\" });", ""],
  ["a second issue is opened", "} else if (open === undefined) await post(", "} else if (body !== \"\") await post("],
];
const tests = (...names: readonly string[]) => names.map((name) => `release/registry/${name}.test.ts`);
const groups = [
  { file: "release/registry/candidate.ts", faults: candidate, run: tests("candidate", "approval") },
  { file: "release/registry/sign.ts", faults: signer, run: tests("sign", "site") },
  { file: "release/registry/sign.ts", faults: theft, run: tests("approval") },
  { file: "release/registry/site.ts", faults: resigned, run: tests("approval") },
  { file: "release/registry/root.ts", faults: removed, run: tests("approval") },
  { file: "release/registry/site.ts", faults: vouched, run: tests("approval") },
  { file: "release/registry/site.ts", faults: site, run: tests("sign", "site") },
  { file: "release/registry/root.ts", faults: roots, run: tests("root") },
  { file: "release/registry/root.ts", faults: forged, run: tests("root", "approval") },
  { file: "scripts/registry-workflows.ts", faults: daily, run: ["scripts/registry-workflows.test.ts"] },
  { file: "scripts/github.ts", faults: issue, run: ["scripts/registry-workflows.test.ts"] },
  { file: workflow("check"), faults: pins, run: tests("workflows") },
  { file: "release/registry/state.ts", faults: clock, run: tests("approval") },
  { file: workflow("publish"), faults: stale, run: tests("approval") },
  { file: workflow("publish"), faults: deployment, run: tests("workflows") },
  { file: workflow("refresh"), faults: renewal, run: tests("workflows") },
];
const [shard, shards] = [Number(process.env.SHARD ?? 0), Number(process.env.SHARDS ?? 1)];
let [green, count] = [0, 0];
const untouched = Bun.spawn(["bun", "test", "--timeout", "60000", ...new Set(groups.flatMap(({ run }) => run))], { stdout: "ignore", stderr: "inherit" });
if ((await untouched.exited) !== 0) {
  console.log("GREEN | no fault counts, the tests fail without one");
  process.exit(1);
}
const pairs: Readonly<Record<string, string>> = { "release/registry/site.ts": "release/registry/state.ts" };
for (const { file: named, faults, run } of groups) {
  for (const [name, from, to] of faults) {
    const other = pairs[named];
    const file = other !== undefined && (await readFile(other, "utf8")).split(from).length === 2 ? other : named;
    const text = await readFile(file, "utf8");
    if (count++ % shards !== shard) continue;
    if (text.split(from).length !== 2) {
      green += 1;
      console.log(`ABSENT | ${name}`);
      continue;
    }
    await writeFile(file, text.replace(from, () => to));
    const child = Bun.spawn(["bun", "test", "--timeout", "60000", ...run], { stdout: "ignore", stderr: "pipe" });
    const output = await child.stderr.text();
    const red = [...new Set([...output.matchAll(/\(fail\) (.+?) \[/gu)].map(([, title]) => title))];
    await child.exited;
    if (red.length === 0) green += 1;
    console.log(`${red.length === 0 ? "GREEN" : "red"} | ${name} | ${red.join("; ")}`);
    await writeFile(file, text);
  }
}
process.exitCode = green === 0 ? 0 : 1;
