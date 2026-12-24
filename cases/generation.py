import sys
p=sys.argv[1]+"/apps/engine/test/fixture/connect.ts"; s=open(p).read()
test='''
describe("PROBE old page mark", () => {
  const isRecord = (value: unknown): value is { readonly [key: string]: unknown } => typeof value === "object" && value !== null;
  const outputOf = (answer: unknown) => (isRecord(answer) && isRecord(answer["result"]) ? answer["result"] : undefined);
  const markOf = (answer: unknown) => outputOf(answer)?.["continuation"];
  const idsOf = (answer: unknown) => {
    const items = outputOf(answer)?.["items"];
    return Array.isArray(items) ? items.map((item) => item.id) : answer;
  };
  const passFrom = async (page: (mark: unknown) => Promise<unknown>, mark: unknown) => {
    const pages: Array<unknown> = [];
    for (let next = mark; next !== undefined && pages.length < 9; ) {
      const answer = await page(next);
      pages.push(idsOf(answer));
      next = markOf(answer);
    }
    return pages;
  };

  test("PROBE disconnect, connect again, old mark", async () => {
    const { root, added, call, engine, signsIn } = await worldOf("generation");
    const { account } = await added();
    const [folder = ""] = foldersIn(root);
    const list = (tool: string, input: object, held = account) => (mark?: unknown) => call(tool, held, { ...input, ...(mark === undefined ? {} : { continuation: mark }) });
    const [conversations, messages] = [list("list_conversations", { limit: 2 }), list("list_messages", { conversation: "c-1" })];
    const first = { conversations: await conversations(), messages: await messages() };
    await callAction(engine.target, "account disconnect", { account });
    const whileDisconnected = await conversations(markOf(first.conversations));
    const again = stateOf(await engine.ends(await engine.start({ account })));
    const old = { conversations: await passFrom(conversations, markOf(first.conversations)), messages: await passFrom(messages, markOf(first.messages)) };
    const fresh = { conversations: idsOf(await conversations()), messages: idsOf(await messages()) };
    console.log("PROBE same", JSON.stringify({ first: { conversations: idsOf(first.conversations), messages: idsOf(first.messages) }, whileDisconnected, again, old, fresh }));

    const second = await messages();
    await callAction(engine.target, "account disconnect", { account });
    const deleted = await answerOf(actionOver(engine.target, "account delete-data", { account, classes: ["mirror"] }));
    const repaired = stateOf(await engine.ends(await engine.start({ account })));
    const after = await passFrom(messages, markOf(second));
    const covered = () => readdirSync(path.join(root, "keys")).flatMap((name) => {
      const generation = new RegExp(`^mirror-${account}-([^-]+)\\\\.key$`).exec(name)?.[1];
      if (generation === undefined) return [];
      const connection = nativeCarrier.openExisting(mirrorLayout(root).fileOf(account, generation), new Uint8Array(readFileSync(path.join(root, "keys", name))));
      const read = (text: string) => { const prepared = nativeCarrier.prepare(connection, text); const values = nativeCarrier.values(prepared); nativeCarrier.finalize(prepared); return values; };
      const held = { generation, rows: read("SELECT kind, id FROM entity WHERE kind = 'message'"), coverage: read("SELECT entity, kind FROM coverage") };
      nativeCarrier.close(connection);
      return [held];
    });
    console.log("PROBE deleted store", JSON.stringify({ deleted, repaired, after, held: covered() }));

    await callAction(engine.target, "account disconnect", { account });
    rmSync(accountLayout(root, folder).root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    const wrong = await signsIn(await engine.start({ account }), "b").catch((error: unknown) => ({ end: String(error) }));
    console.log("PROBE other person", JSON.stringify({ end: wrong.end, answer: await conversations(markOf(first.conversations)) }));

    const gone = await answerOf(actionOver(engine.target, "account delete-data", { account, classes: ["mirror", "browser"] }));
    const other = await signsIn(await engine.start({ integration }), "b");
    const foreign = "account" in other.end ? other.end.account : "none";
    const strange = { conversations: await list("list_conversations", { limit: 2 }, foreign)(markOf(first.conversations)), messages: await list("list_messages", { conversation: "c-1" }, foreign)(markOf(first.messages)) };
    console.log("PROBE other account", JSON.stringify({ gone, end: other.end, strange }));
  }, 240_000);
});
'''
s=s.replace('import { rmSync } from "node:fs";','import { readdirSync, readFileSync, rmSync } from "node:fs";\nimport { mirrorLayout } from "../../src/mirror-layout.ts";\nimport { nativeCarrier } from "../mirror-start.ts";')
open(p,"w").write(s.rstrip()+"\n"+test)
