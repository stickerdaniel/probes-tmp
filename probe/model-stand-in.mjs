import fs from "node:fs";
import http from "node:http";
const [port, log] = process.argv.slice(2);
http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    let parsed = {};
    try { parsed = JSON.parse(body); } catch {}
    fs.appendFileSync(log, `${JSON.stringify({ at: Date.now(), url: request.url, offered: /mcp__ownmcp/.test(body) })}\n`);
    const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    if (request.url.includes("/messages")) {
      response.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: parsed.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: "ok" } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
      send("message_stop", {});
      return response.end();
    }
    if (request.url.includes("/responses")) {
      response.writeHead(200, { "content-type": "text/event-stream" });
      const item = { id: "m1", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "ok", annotations: [] }] };
      send("response.created", { response: { id: "r1" } });
      send("response.output_item.done", { output_index: 0, item });
      send("response.completed", { response: { id: "r1", output: [item], usage: { input_tokens: 1, input_tokens_details: null, output_tokens: 1, output_tokens_details: null, total_tokens: 2 } } });
      return response.end();
    }
    response.writeHead(404, { "content-type": "application/json" }).end("{}");
  });
}).listen(Number(port), "127.0.0.1");
