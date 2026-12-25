import re
native = open("probe/shell-native.py", encoding="utf8").read()
body = native[native.index("s = s[:at] + '''") + len("s = s[:at] + '''"):native.index("export const startWithoutHandles = (executable: string, args: ReadonlyArray<string>, directory: string) => {\n  if (!require")]
head = '''import { CFunction, dlopen, FFIType as T, ptr, read } from "bun:ffi";
declare const self: Worker;
const user = dlopen("user32.dll", { GetShellWindow: { args: [], returns: T.u64 } }).symbols;
const view = (size: number) => new DataView(new ArrayBuffer(size));
const handleAt = (buffer: DataView, offset = 0) => buffer.getBigUint64(offset, true);
const wide = (text: string) => Buffer.from(`${text}\\0`, "utf16le");

'''
tail = '''
self.onmessage = ({ data }: MessageEvent<{ readonly executable: string; readonly args: ReadonlyArray<string>; readonly directory: string }>) => {
  try {
    throughExplorer(data.executable, data.args, data.directory);
    self.postMessage("explorer");
  } catch (error) {
    self.postMessage(`refused, ${error}`);
  }
};
'''
body = body.replace("\\\\", "\\")
open("packages/mirror/explorer-worker.ts", "w", encoding="utf8", newline="\n").write(head + body + tail)
open("packages/mirror/explorer.ts", "w", encoding="utf8", newline="\n").write('''const workerUrl = new URL("./explorer-worker.ts", import.meta.url);
export const askExplorer = async (executable: string, args: ReadonlyArray<string>, directory: string) => {
  const worker = new Worker(workerUrl);
  const answer = new Promise<string>((resolve) => {
    worker.onmessage = ({ data }: MessageEvent<string>) => resolve(data);
    worker.onerror = (event) => resolve(`refused, worker ${event.message}`);
    worker.postMessage({ executable, args, directory });
  });
  const said = await Promise.race([answer, Bun.sleep(3_000).then(() => "refused, no answer in 3 s")]);
  worker.terminate();
  return said;
};
''')
p = "packages/browser/windows.ts"
s = open(p, encoding="utf8").read()
s += '''
export const startApart = async (executable: string, args: ReadonlyArray<string>, directory: string) => {
  const { appendFileSync, existsSync } = await import("node:fs");
  if (!existsSync(executable)) throw new Error(`${executable} is missing`);
  const from = performance.now();
  const { askExplorer } = await import("../mirror/explorer.ts");
  const said = await askExplorer(executable, args, directory);
  appendFileSync(`${process.env["TEMP"] ?? "."}\\\\probe-ways.txt`, `${said} after ${Math.round(performance.now() - from)} ms\\n`);
  if (said !== "explorer") startWithoutHandles(executable, args, directory);
};
'''
open(p, "w", encoding="utf8", newline="\n").write(s)
def swap(path, old, new):
    text = open(path, encoding="utf8").read()
    assert old in text, (path, old)
    open(path, "w", encoding="utf8", newline="\n").write(text.replace(old, new, 1))
swap("apps/engine/src/launch.ts", ".startWithoutHandles(shell", ".startApart(shell")
swap("apps/engine/build.ts", 'path.join(mirror, "credential-linux-worker.ts"),', 'path.join(mirror, "credential-linux-worker.ts"), path.join(mirror, "explorer-worker.ts"),')
