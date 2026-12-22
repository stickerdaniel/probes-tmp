const script = `ObjC.import("AppKit");
ObjC.import("CoreGraphics");
function run() {
  const list = (option) => {
    const found = ObjC.castRefToObject($.CGWindowListCopyWindowInfo(option, $.kCGNullWindowID));
    const pids = [];
    for (let index = 0; index < found.count; index++) {
      const window = found.objectAtIndex(index);
      const bounds = window.objectForKey("kCGWindowBounds");
      if (window.objectForKey("kCGWindowLayer").intValue !== 0 || bounds.objectForKey("Width").doubleValue < 200 || bounds.objectForKey("Height").doubleValue < 100) continue;
      pids.push(window.objectForKey("kCGWindowOwnerPID").intValue);
    }
    return pids;
  };
  const app = $.NSWorkspace.sharedWorkspace.frontmostApplication;
  return JSON.stringify({ shown: list($.kCGWindowListOptionOnScreenOnly), front: app.processIdentifier, name: ObjC.unwrap(app.localizedName) });
}`;

export const look = (pid: number) => {
  const { stdout, stderr } = Bun.spawnSync(["osascript", "-l", "JavaScript", "-e", script], { stdout: "pipe", stderr: "pipe" });
  const text = stdout.toString();
  if (text === "") throw new Error(stderr.toString());
  const { shown, front, name }: { readonly shown: ReadonlyArray<number>; readonly front: number; readonly name: string } = JSON.parse(text);
  const windows = shown.filter((owner) => owner === pid).length;
  return { windows, minimized: windows === 0, front: shown[0] === pid, active: front === pid, foreground: name, order: shown };
};

export const cover = () => {
  Bun.spawnSync(["open", "-a", "TextEdit", "README.md"]);
  Bun.sleepSync(4_000);
  return () => void Bun.spawnSync(["pkill", "-x", "TextEdit"]);
};

const stackScript = (pid: number) => `ObjC.import("CoreGraphics");
const found = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID));
const names = [];
for (let index = 0; index < found.count; index++) {
  const window = found.objectAtIndex(index);
  const bounds = window.objectForKey("kCGWindowBounds");
  const width = bounds.objectForKey("Width").doubleValue;
  if (window.objectForKey("kCGWindowLayer").intValue !== 0 || width < 200 || bounds.objectForKey("Height").doubleValue < 100) continue;
  names.push(window.objectForKey("kCGWindowOwnerPID").intValue !== ${pid} ? "other" : width < 600 ? "popup" : "main");
}
JSON.stringify(names)`;

export const stack = (pid: number): ReadonlyArray<string> => JSON.parse(Bun.spawnSync(["osascript", "-l", "JavaScript", "-e", stackScript(pid)], { stdout: "pipe", stderr: "ignore" }).stdout.toString());
