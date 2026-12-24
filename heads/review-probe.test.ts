import { afterEach, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { accountLayout } from "@ownmcp/browser/profile";
import { Effect } from "effect";
import { scratch } from "../test/harness.ts";
import { actionOver, callAction, fixtureSite, mcpAt } from "../test/platform-engine.ts";
import { answerOf, assistantAt, closeAll, grantedIn, joinedIn, startedAt } from "../test/registered-accounts.ts";
import { filledStoresIn, foldersIn, inFenceFile, keysIn } from "../test/saved-accounts.ts";
import { freshGrant, stdio } from "./profiles.ts";

afterEach(closeAll);
const left = (root: string) => ({ stores: filledStoresIn(root), keys: keysIn(root), folders: foldersIn(root), people: inFenceFile(root, "SELECT account FROM identity").flat(), erasures: inFenceFile(root, "SELECT account, selection, removed FROM erasure") });
const folderFor = (root: string, account: string) => {
  const folder = accountLayout(root, String(inFenceFile(root, `SELECT folder FROM identity WHERE account = '${account}'`)[0]?.[0])).root;
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "profile"), account);
};

for (const desktopControl of [true, false]) for (const kind of ["fresh", "readWrite", "read"] as const)
  test(`listing ${desktopControl} ${kind}`, async () => {
    const root = scratch("probe-list");
    const [account = ""] = await joinedIn(root, 1);
    folderFor(root, account);
    if (kind !== "fresh") grantedIn(root, { [account]: kind });
    const grants = kind === "fresh" ? [freshGrant(stdio("default"))] : JSON.parse(await Bun.file(path.join(root, "profiles.json")).text()).grants;
    writeFileSync(path.join(root, "profiles.json"), JSON.stringify({ profiles: [{ id: "default", desktopControl }], grants }));
    const { target, stop } = await startedAt(root, () => Effect.succeed(fixtureSite().executor));
    await callAction(target, "account disconnect", { account });
    const other = await mcpAt(target, "other");
    const client = await mcpAt(target, "default");
    const input = { account, classes: ["mirror", "browser"] };
    const replies = [];
    for (const held of [client, other]) for (const [name, args] of [
      ["ownmcp_account_delete_data", input], ["account delete-data", input], ["ownmcp_account_delete-data", input],
      ["ownmcp_tool_call", { tool: "account delete-data", account, input }], ["ownmcp_tool_call", { tool: "ownmcp_account_delete_data", account, input }],
      ["ownmcp_catalog_call", { tool: "ownmcp_account_delete_data", account, input }],
      ["ownmcp_schema", { action: "account delete-data", ...input }],
    ] as const) { const r = await held.called(name, args as never); replies.push([name, r.error?.code ?? r.error?.message ?? JSON.stringify(r.result).slice(0, 160)]); }
    const names = JSON.stringify((await client.called("ownmcp_schema", {})).result ?? null).includes("delete-data");
    const listed = [...(await client.listed()), ...(await other.listed())].filter((n) => n.includes("delete"));
    client.close(); other.close();
    await stop();
    const after = left(root);
    console.log(JSON.stringify({ desktopControl, kind, listed, names, replies, after }));
    expect(listed).toEqual([]);
    expect(names).toBe(false);
    expect(after).toEqual({ stores: [account], keys: [account], folders: [account], people: [account], erasures: [] });
  }, 60000);

test("every open action, a partly deleted account and a restart leave the data", async () => {
  const root = scratch("probe-all");
  const [account = "", partly = ""] = await joinedIn(root, 2);
  folderFor(root, account); folderFor(root, partly);
  writeFileSync(path.join(root, "profiles.json"), JSON.stringify({ profiles: [{ id: "default", desktopControl: true }], grants: [freshGrant(stdio("default"))] }));
  const first = await startedAt(root, () => Effect.succeed(fixtureSite().executor));
  await callAction(first.target, "account disconnect", { account: partly });
  const partial = await callAction(first.target, "account delete-data", { account: partly, classes: ["browser"] });
  const { outcome, listed, close } = await assistantAt(first.target);
  const answers: Record<string, unknown> = {};
  const storage = (await outcome("ownmcp_storage_show", {})) as { selections?: Array<{ id: string }> };
  answers["reclaim offers"] = storage.selections?.length;
  for (const name of (await listed()).filter((n) => n !== "ownmcp_account_disconnect")) for (const a of [account, partly]) {
    const args = name === "ownmcp_storage_reclaim" ? { selections: [a, ...(storage.selections ?? []).map(({ id }) => id)] } : /limit|schedule|pause|resume/.test(name) ? { account: a } : name === "ownmcp_settings_set" ? { autostart: true } : {};
    const answer = await Promise.race([outcome(name, args as never), Bun.sleep(5_000).then(() => "no answer within 5 seconds")]);
    answers[`${name} ${a === account ? "whole" : "partly"}`] = typeof answer === "object" ? "answered" : answer;
  }
  console.log(JSON.stringify({ asked: answers }));
  answers["disconnect"] = await outcome("ownmcp_account_disconnect", { account });
  answers["disconnect partly"] = await outcome("ownmcp_account_disconnect", { account: partly });
  close();
  await first.stop();
  const before = left(root);
  const second = await startedAt(root, () => Effect.succeed(fixtureSite().executor));
  await callAction(second.target, "account list", {});
  await Bun.sleep(33_000);
  await second.stop();
  const after = left(root);
  console.log(JSON.stringify({ partial, answers, before, after }));
  expect(after).toEqual(before);
  expect([after.stores.toSorted(), after.folders]).toEqual([[account, partly].toSorted(), [account]]);
  const third = await startedAt(root, () => Effect.succeed(fixtureSite().executor));
  const owner = await answerOf(actionOver(third.target, "account delete-data", { account, classes: ["mirror", "browser"] }));
  await third.stop();
  console.log(JSON.stringify({ owner, end: left(root) }));
  expect(left(root).stores).toEqual([partly]);
}, 120000);
