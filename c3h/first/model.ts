import { appendFileSync } from "node:fs";

const [port = "8911", log = "model.log", wanted = "read_marker"] = process.argv.slice(2);

type Tool = { readonly name: string };
type Message = { readonly role: string; readonly content: unknown };

const note = (line: object) => appendFileSync(log, `${JSON.stringify(line)}\n`);

const step = (tools: ReadonlyArray<Tool>, messages: ReadonlyArray<Message>) => {
  const said = JSON.stringify(messages);
  const tool = tools.find(({ name }) => name.endsWith(wanted));
  const search = tools.find(({ name }) => name === "ToolSearch");
  const marker = /MARK-[0-9a-f-]+/.exec(said)?.[0];
  if (marker !== undefined) return { text: `The marker is ${marker}.` };
  if (tool !== undefined) return { call: tool.name, input: {} };
  if (tools.some(({ name }) => name === "CallMcpTool")) return said.includes('"GetMcpTools"') ? { call: "CallMcpTool", input: { server: "probe", toolName: wanted, arguments: {} } } : { call: "GetMcpTools", input: { server: "probe", toolName: wanted } };
  if (search !== undefined && !said.includes("tool_result")) return { call: "ToolSearch", input: { query: `select:mcp__probe__${wanted}`, max_results: 5 } };
  if (search !== undefined && said.includes(wanted)) return { call: `mcp__probe__${wanted}`, input: {} };
  return { text: "No such tool." };
};

const events = (list: ReadonlyArray<readonly [string | undefined, unknown]>) =>
  new Response(list.map(([event, data]) => `${event === undefined ? "" : `event: ${event}\n`}data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });

const anthropic = (body: { model: string; stream?: boolean; tools?: ReadonlyArray<Tool>; messages: ReadonlyArray<Message> }) => {
  const next = step(body.tools ?? [], body.messages);
  const id = `msg_${crypto.randomUUID()}`;
  const block = next.call === undefined ? { type: "text", text: next.text } : { type: "tool_use", id: `toolu_${crypto.randomUUID().replaceAll("-", "")}`, name: next.call, input: next.input };
  const stop = next.call === undefined ? "end_turn" : "tool_use";
  const message = { id, type: "message", role: "assistant", model: body.model, content: [block], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
  if (body.stream !== true) return Response.json(message);
  const delta = next.call === undefined ? { type: "text_delta", text: next.text } : { type: "input_json_delta", partial_json: JSON.stringify(next.input) };
  const empty = next.call === undefined ? { type: "text", text: "" } : { ...block, input: {} };
  return events([
    ["message_start", { type: "message_start", message: { ...message, content: [], stop_reason: null } }],
    ["content_block_start", { type: "content_block_start", index: 0, content_block: empty }],
    ["content_block_delta", { type: "content_block_delta", index: 0, delta }],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } }],
    ["message_stop", { type: "message_stop" }],
  ]);
};

const chat = (body: { model: string; stream?: boolean; tools?: ReadonlyArray<{ readonly function: Tool }>; messages: ReadonlyArray<Message> }) => {
  const next = step((body.tools ?? []).map((tool) => tool.function), body.messages);
  const base = { id: `chatcmpl-${crypto.randomUUID()}`, created: 1, model: body.model };
  const call = next.call === undefined ? undefined : { id: `call_${crypto.randomUUID()}`, type: "function", function: { name: next.call, arguments: JSON.stringify(next.input) } };
  const finish = call === undefined ? "stop" : "tool_calls";
  const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 };
  if (body.stream !== true) return Response.json({ ...base, object: "chat.completion", choices: [{ index: 0, finish_reason: finish, message: { role: "assistant", content: next.text ?? null, ...(call === undefined ? {} : { tool_calls: [call] }) } }], usage });
  const chunk = (delta: object, reason: string | null) => ({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: reason }] });
  return events([
    [undefined, chunk({ role: "assistant", ...(call === undefined ? { content: next.text } : { tool_calls: [{ index: 0, ...call }] }) }, null)],
    [undefined, { ...chunk({}, finish), usage }],
    [undefined, "[DONE]"],
  ]);
};

Bun.serve({
  hostname: "127.0.0.1",
  port: Number(port),
  idleTimeout: 60,
  fetch: async (request) => {
    const { pathname } = new URL(request.url);
    const body = request.method === "POST" ? await request.json().catch(() => undefined) : undefined;
    const tools = (body?.tools ?? []).map((tool: { name?: string; function?: Tool }) => tool.name ?? tool.function?.name);
    note({ at: new Date().toISOString(), method: request.method, pathname, agent: request.headers.get("user-agent"), model: body?.model, stream: body?.stream, tools: tools.length, ours: tools.filter((name: string | undefined) => name?.includes(wanted)), search: tools.includes("ToolSearch"), messages: body?.messages?.length });
    if (pathname.endsWith("/messages/count_tokens")) return Response.json({ input_tokens: 1 });
    if (pathname.endsWith("/messages") && body !== undefined) return anthropic(body);
    if (pathname.endsWith("/chat/completions") && body !== undefined) return chat(body);
    if (pathname.endsWith("/models")) return Response.json({ object: "list", data: [{ id: "scripted", object: "model", created: 1, owned_by: "probe" }] });
    return Response.json({ error: { type: "not_found_error", message: "Not scripted." } }, { status: 404 });
  },
});
