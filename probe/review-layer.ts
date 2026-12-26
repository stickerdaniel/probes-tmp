import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { credentialId } from "../credential.ts";
import { type Damage, damaged, keychainOf, newDefaultKeychain, newDefaultOf, privateKeychain, repaired, security } from "./keychain.ts";

const childFile = path.join(import.meta.dir, "keychain-child.ts");
const item = (account: string) => ["-s", "dev.ownmcp.desktop", "-a", credentialId({ purpose: "mirror", account, generation: "g1" })];
const steps = async (home: string, ...words: ReadonlyArray<string>) => {
  const child = Bun.spawn([process.execPath, childFile, "{}", ...words], { env: { ...process.env, HOME: home }, stdin: "ignore", stdout: "pipe", stderr: "inherit" });
  const [, stdout] = await Promise.all([child.exited, child.stdout.text()]);
  const answers: ReadonlyArray<{ _tag?: string; cause?: string; digest?: string } | null> = JSON.parse(stdout);
  return words.map((word, at) => `${word}=${answers[at]?._tag ?? "-"}${answers[at]?.cause ? `(${answers[at]?.cause})` : ""}${answers[at]?.digest ? `:${answers[at]?.digest?.slice(0, 6)}` : ""}`).join("  ");
};
const say = (step: string, value: unknown) => console.log(`${step}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
const inFile = async (home: string, file: string, account = "a") => (await security(home, "find-generic-password", ...item(account), file)).code;
const world = async (name: string, use: (home: string) => Promise<void>) => {
  console.log(`\n## ${name}`);
  const home = mkdtempSync(path.join("/tmp", "ownmcp-review-"));
  await privateKeychain(home);
  try { await use(home); } catch (error) { console.log(`THREW ${error}`); } finally { rmSync(home, { recursive: true, force: true }); }
};

for (const order of ["other default first", "key's Keychain first"] as const)
  for (const damage of ["moved", "unreadable", "overwritten"] as const satisfies ReadonlyArray<Damage>)
    await world(`the key is in Keychain A, Keychain B is the default and open, the file of A was ${damage}, list order: ${order}`, async (home) => {
      say("made", await steps(home, "create:a:1"));
      await newDefaultKeychain(home);
      if (order === "key's Keychain first") await security(home, "list-keychains", "-d", "user", "-s", keychainOf(home), newDefaultOf(home));
      say("running", await steps(home, "lookup:a", `damage:${damage}`, "lookup:a", "remove:a", "keyring"));
      say("started", await steps(home, "lookup:a", "remove:a", "create:a:2", "lookup:a"));
      repaired(home);
      say("A is back, the tool finds the item in A with code", await inFile(home, keychainOf(home)));
      say("A is back, the tool finds the item in B with code", await inFile(home, newDefaultOf(home)));
      say("A is back", await steps(home, "lookup:a", "remove:a", "lookup:a", "remove:a", "lookup:a"));
    });

await world("A left the search list and its file is whole", async (home) => {
  say("made", await steps(home, "create:a:1"));
  await newDefaultKeychain(home);
  await security(home, "list-keychains", "-d", "user", "-s", newDefaultOf(home));
  say("started", await steps(home, "lookup:a", "remove:a"));
  say("the tool finds the item in A with code", await inFile(home, keychainOf(home)));
});

await world("another program of the user reads the key with no window", async (home) => {
  say("made", await steps(home, "create:a:1"));
  const read = Bun.spawnSync(["/bin/sh", "-c", `/usr/bin/security find-generic-password -s dev.ownmcp.desktop -a ${credentialId({ purpose: "mirror", account: "a", generation: "g1" })} -w | wc -c`], { env: { ...process.env, HOME: home } });
  say("characters", read.stdout.toString().trim());
});

await world("A and B both hold an item for the same key", async (home) => {
  say("made", await steps(home, "create:a:1"));
  await newDefaultKeychain(home);
  await security(home, "add-generic-password", ...item("a"), "-w", "0".repeat(64), newDefaultOf(home));
  say("removed", await steps(home, "lookup:a", "remove:a", "lookup:a"));
  say("the tool finds the item in A, B with code", [await inFile(home, keychainOf(home)), await inFile(home, newDefaultOf(home))]);
});
