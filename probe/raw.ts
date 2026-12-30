export type Step = number | Uint8Array | string;
export const raw = (page: string, headers: ReadonlyArray<string>, steps: ReadonlyArray<Step>) => {
  const write = (socket: any, bytes: Uint8Array | string) => new Promise<void>((ok) => {
    let left = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
    const push = () => { left = left.subarray(Math.max(0, socket.write(left))); if (left.length === 0 || socket.readyState !== 1) ok(); else socket.data.drained = push; };
    push();
  });
  const server = Bun.listen<any>({ hostname: "127.0.0.1", port: 0, socket: {
    open: (socket) => { socket.data = { text: "" }; },
    drain: (socket) => { const next = socket.data.drained; socket.data.drained = undefined; next?.(); },
    data: async (socket, chunk) => {
      socket.data.text += chunk.toString();
      if (!socket.data.text.includes("\r\n\r\n")) return;
      const isData = socket.data.text.startsWith("GET /data ");
      socket.data.text = "";
      await write(socket, `HTTP/1.1 200 OK\r\nConnection: close\r\n${(isData ? ["Content-Type: text/plain", ...headers] : ["Content-Type: text/html", `Content-Length: ${page.length}`]).join("\r\n")}\r\n\r\n`);
      for (const step of isData ? steps : [page]) await (typeof step === "number" ? new Promise((ok) => setTimeout(ok, step)) : write(socket, step));
      socket.end();
    },
  } });
  return { port: server.port, stop: () => server.stop(true) };
};
