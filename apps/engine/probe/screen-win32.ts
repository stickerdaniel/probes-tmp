import { dlopen, FFIType as T, ptr } from "bun:ffi";

const user = dlopen("user32.dll", {
  FindWindowExW: { args: [T.u64, T.u64, T.ptr, T.ptr], returns: T.u64 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  IsWindowVisible: { args: [T.u64], returns: T.i32 },
  IsIconic: { args: [T.u64], returns: T.i32 },
  ShowWindowAsync: { args: [T.u64, T.i32], returns: T.i32 },
  GetForegroundWindow: { args: [], returns: T.u64 },
  GetLastInputInfo: { args: [T.ptr], returns: T.i32 },
  SystemParametersInfoW: { args: [T.u32, T.u32, T.ptr, T.u32], returns: T.i32 },
  GetWindowTextW: { args: [T.u64, T.ptr, T.i32], returns: T.i32 },
  GetWindowTextLengthW: { args: [T.u64], returns: T.i32 },
}).symbols;

const ticks = dlopen("kernel32.dll", { GetTickCount: { args: [], returns: T.u32 } }).symbols;

export const input = () => {
  const last = Uint32Array.of(8, 0);
  const lock = Uint32Array.of(0);
  user.GetLastInputInfo(ptr(last));
  user.SystemParametersInfoW(0x2000, 0, ptr(lock), 0);
  return { sinceInputMs: ticks.GetTickCount() - (last[1] ?? 0), lockMs: lock[0] };
};

const titled = () => {
  const found: Array<{ readonly window: bigint; readonly owner: number }> = [];
  for (let window = user.FindWindowExW(0n, 0n, null, null); window !== 0n; window = user.FindWindowExW(0n, window, null, null)) {
    if (!user.IsWindowVisible(window) || user.GetWindowTextLengthW(window) === 0) continue;
    const owner = Uint32Array.of(0);
    user.GetWindowThreadProcessId(window, ptr(owner));
    found.push({ window, owner: owner[0] ?? 0 });
  }
  return found;
};

export const look = (pid: number) => {
  const all = titled();
  const mine = all.filter(({ owner }) => owner === pid);
  const [first] = mine;
  const order = all.filter(({ window }) => !user.IsIconic(window)).map(({ owner }) => owner);
  return { windows: mine.length, minimized: first !== undefined && user.IsIconic(first.window) !== 0, front: order[0] === pid, active: first !== undefined && user.GetForegroundWindow() === first.window, foreground: all.find(({ window }) => window === user.GetForegroundWindow())?.owner ?? 0, order };
};

export const minimize = (pid: number) => {
  for (const { window, owner } of titled()) if (owner === pid) user.ShowWindowAsync(window, 6);
};

export const cover = () => {
  const child = Bun.spawn(["powershell.exe", "-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.Text = 'cover'; $f.WindowState = 'Maximized'; $f.Add_Shown({ $f.Activate() }); [System.Windows.Forms.Application]::Run($f)"], { stdin: "ignore", stdout: "ignore", stderr: "inherit" });
  Bun.sleepSync(4_000);
  return () => child.kill();
};

const nameOf = (window: bigint) => {
  const text = new Uint16Array(256);
  const length = user.GetWindowTextW(window, ptr(text), 256);
  return Buffer.from(text.buffer, 0, length * 2).toString("utf16le");
};

export const stack = (pid: number): ReadonlyArray<string> =>
  titled()
    .filter(({ window }) => !user.IsIconic(window))
    .map(({ window, owner }) => (owner !== pid ? "other" : nameOf(window).startsWith("popup") ? "popup" : "main"));
