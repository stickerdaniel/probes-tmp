import { readFileSync, statSync } from "node:fs";
import path from "node:path";

type Change = { at: number; id: string; label: string };
type Shown = { number: number; owner: number; minimized?: boolean; program?: string; title?: string; width?: number; height?: number };

const letters = "asdfhgzxcv";
const ran = async (command: Array<string>) => {
  const child = Bun.spawn(command, { stdout: "ignore", stderr: "inherit" });
  if ((await child.exited) !== 0) throw new Error(`${command.join(" ").slice(0, 120)} ended with ${child.exitCode}`);
};
const lines = async (stream: ReadableStream<Uint8Array>, each: (line: string) => void) => {
  let rest = "";
  const decoder = new TextDecoder();
  for await (const chunk of stream) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = parts.pop() ?? "";
    for (const part of parts) if (part.trim() !== "") each(part.trim());
  }
};

const linux = async (folder: string) => {
  const { shownWindows } = await import("./user-windows-linux.ts");
  await ran(["xset", "r", "off"]);
  const running: Array<Bun.Subprocess> = [];
  const nameOf = (id: string) => /= "(.*)"/.exec(Bun.spawnSync(["xprop", "-id", id, "_NET_WM_NAME"], { stderr: "ignore" }).stdout.toString())?.[1] ?? /= "(.*)"/.exec(Bun.spawnSync(["xprop", "-id", id, "WM_NAME"], { stderr: "ignore" }).stdout.toString())?.[1] ?? "?";
  return {
    type: (count: number, delay: number) => ran(["xdotool", "type", "--delay", String(delay), letters.repeat(Math.ceil(count / letters.length)).slice(0, count)]),
    raise: async (_pid: number) => {},
    click: (x: number, y: number) => ran(["xdotool", "mousemove", String(x), String(y), "click", "1"]),
    watch: (changed: (change: Change) => void) => {
      const spying = Bun.spawn(["xprop", "-root", "-spy", "_NET_ACTIVE_WINDOW"], { stdout: "pipe" });
      running.push(spying);
      let last = "";
      void lines(spying.stdout, (line) => {
        const at = Date.now();
        const id = /0x[a-f\d]+/.exec(line)?.[0] ?? "none";
        if (id === last) return;
        last = id;
        changed({ at, id, label: id === "none" || id === "0x0" ? "none" : `${id} ${nameOf(id)}` });
      });
      return { stop: () => spying.kill() };
    },
    app: async ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => {
      const file = `${folder}-keys`;
      const xterm = Bun.spawn(["xterm", "-T", "OTHER PROGRAM", "-geometry", `${Math.floor(width / 6)}x${Math.floor(height / 13)}+${x}+${y}`, "-e", "sh", "-c", `stty raw -echo; exec cat > '${file}'`], { stdout: "ignore", stderr: "inherit" });
      running.push(xterm);
      const count = () => {
        try {
          return statSync(file).size;
        } catch {
          return 0;
        }
      };
      return { count };
    },
    everything: (_pid: number): Array<Shown> =>
      [...Bun.spawnSync(["xwininfo", "-root", "-tree"], { stderr: "ignore" }).stdout.toString().matchAll(/^\s+(0x[0-9a-f]+) (.*?): \(.*?\)\s+(\d+)x(\d+)\+/gm)]
        .filter(([, , , width, height]) => Number(width) > 100 && Number(height) > 60)
        .map(([, id = "0", title, width, height]) => ({ number: Number(id), owner: 0, title: `X window ${title}`, width: Number(width), height: Number(height), where: "any X window" })) as Array<Shown>,
    windows: (): Array<Shown> => shownWindows().map(({ number, owner, details }) => ({ number, owner, ...details() })),
    hiddenWindows: (pid: number): ReadonlyArray<string> => {
      const env = Object.fromEntries(readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").map((one) => [one.slice(0, one.indexOf("=")), one.slice(one.indexOf("=") + 1)]).filter(([name]) => name === "DISPLAY" || name === "XAUTHORITY"));
      const output = (...command: Array<string>) => Bun.spawnSync(command, { env: { ...process.env, ...env }, stderr: "ignore" }).stdout.toString();
      return (output("xprop", "-root", "_NET_CLIENT_LIST").match(/0x[0-9a-f]+/g) ?? []).map((id) => /= "(.*)"/.exec(output("xprop", "-id", id, "_NET_WM_NAME"))?.[1] ?? /= "(.*)"/.exec(output("xprop", "-id", id, "WM_NAME"))?.[1] ?? "?");
    },
    stop: () => running.forEach((child) => child.kill()),
  };
};

const helped = async (command: Array<string>) => {
  const running: Array<Bun.Subprocess> = [];
  if (process.platform === "win32") await ran([...command, "clear", "questions"]).catch((error) => console.log(`clear: ${error}`));
  return {
    type: (count: number, delay: number) => ran([...command, "type", String(count), String(delay)]),
    raise: (pid: number) => (process.platform === "win32" ? ran([...command, "raise", String(pid)]) : Promise.resolve()),
    click: (x: number, y: number) => ran([...command, "click", String(x), String(y)]),
    watch: (changed: (change: Change) => void) => {
      const watching = Bun.spawn([...command, "watch"], { stdout: "pipe", stderr: "inherit" });
      running.push(watching);
      void lines(watching.stdout, (line) => {
        const [at = "0", id = "", ...label] = line.split(" ");
        changed({ at: Number(at), id, label: `${id} ${label.join(" ")}` });
      });
      return { stop: () => watching.kill() };
    },
    app: async ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => {
      let keys = 0;
      const app = Bun.spawn([...command, "app", String(x), String(y), String(width), String(height)], { stdout: "pipe", stderr: "inherit" });
      running.push(app);
      void lines(app.stdout, (line) => {
        if (line === "k") keys++;
      });
      return { count: () => keys };
    },
    hiddenWindows: (_pid: number): ReadonlyArray<string> => (process.platform === "win32" ? JSON.parse(Bun.spawnSync([...command, "hidden"], { stderr: "inherit" }).stdout.toString() || "[]") : []),
    everything: (pid: number): Array<Shown> => (process.platform === "darwin" ? JSON.parse(Bun.spawnSync([...command, "everything", String(pid)], { stderr: "inherit" }).stdout.toString() || "[]") : []),
    windows: (): Array<Shown> => JSON.parse(Bun.spawnSync([...command, "windows"], { stderr: "inherit" }).stdout.toString() || "[]"),
    stop: () => running.forEach((child) => child.kill()),
  };
};

export const makeHand = (folder: string) => {
  if (process.platform === "linux") return linux(folder);
  if (process.platform === "win32") return helped([process.execPath, path.join(import.meta.dir, "click-window-win32.ts")]);
  const binary = process.env["PROBE_HAND"];
  if (binary === undefined || readFileSync(binary).length === 0) throw new Error("PROBE_HAND names no helper");
  return helped([binary]);
};
