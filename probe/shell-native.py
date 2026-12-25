p = "packages/browser/windows.ts"
s = open(p, encoding="utf8").read()
s = s.replace('import { dlopen, FFIType as T, ptr } from "bun:ffi";', 'import { CFunction, dlopen, FFIType as T, ptr, read } from "bun:ffi";', 1)
s = s.replace("export const startWithoutHandles =", "const startByItself =", 1)
s = s.replace("  CloseDesktop: {", "  GetShellWindow: { args: [], returns: T.u64 },\n  CloseDesktop: {", 1)
at = s.index("const makeDesktop")
s = s[:at] + '''const identifier = (text: string) => {
  const bytes = Buffer.from(text.replaceAll("-", ""), "hex");
  for (const [from, to] of [[0, 4], [4, 6], [6, 8]]) bytes.subarray(from, to).reverse();
  return bytes;
};

const succeeded = (result: number, operation: string) => {
  if (result < 0) throw new Error(`${operation} failed with result ${(result >>> 0).toString(16)}`);
};

const throughExplorer = (executable: string, args: ReadonlyArray<string>, directory: string) => {
  if (user.GetShellWindow() === 0n) throw new Error("no shell window");
  const ole = dlopen("ole32.dll", { CoInitializeEx: { args: [T.ptr, T.u32], returns: T.i32 }, CoCreateInstance: { args: [T.ptr, T.ptr, T.u32, T.ptr, T.ptr], returns: T.i32 } }).symbols;
  const automation = dlopen("oleaut32.dll", { SysAllocString: { args: [T.ptr], returns: T.u64 }, SysFreeString: { args: [T.u64], returns: T.void } }).symbols;
  const objects: bigint[] = [];
  const texts: bigint[] = [];
  const method = (object: bigint, slot: number, types: ReadonlyArray<T>) => CFunction({ ptr: read.ptr(read.ptr(Number(object), 0), slot * 8), args: [T.u64, ...types], returns: T.i32 });
  const given = (operation: string, call: (into: number) => number) => {
    const into = view(8);
    succeeded(call(ptr(into)), operation);
    const object = handleAt(into);
    if (object === 0n) throw new Error(`${operation} gave no object`);
    objects.push(object);
    return object;
  };
  const as = (object: bigint, name: string) => {
    const wanted = identifier(name);
    return given(`QueryInterface ${name}`, (into) => method(object, 0, [T.ptr, T.ptr])(object, ptr(wanted), into));
  };
  const variant = (kind: number, value: bigint) => {
    const held = view(24);
    held.setUint16(0, kind, true);
    held.setBigUint64(8, value, true);
    return held;
  };
  const text = (value: string) => {
    const allocated = automation.SysAllocString(ptr(wide(value)));
    texts.push(allocated);
    return allocated;
  };
  try {
    succeeded(ole.CoInitializeEx(null, 2), "CoInitializeEx");
    const [shellWindows, windowsKind] = [identifier("9BA05972-F6A8-11CF-A442-00A0C90A8F39"), identifier("85CB6900-4D95-11CF-960C-0080C7F4EE85")];
    const windows = given("CoCreateInstance ShellWindows", (into) => ole.CoCreateInstance(ptr(shellWindows), null, 4, ptr(windowsKind), into));
    const [place, root, window] = [variant(3, 0n), variant(0, 0n), view(8)];
    const desktop = given("FindWindowSW", (into) => method(windows, 15, [T.ptr, T.ptr, T.i32, T.ptr, T.i32, T.ptr])(windows, ptr(place), ptr(root), 8, ptr(window), 1, into));
    const provider = as(desktop, "6D5140C1-7436-11CE-8034-00AA006009FA");
    const [topLevel, browserKind] = [identifier("4C96BE40-915C-11CF-99D3-00AA004AE837"), identifier("000214E2-0000-0000-C000-000000000046")];
    const browser = given("QueryService", (into) => method(provider, 3, [T.ptr, T.ptr, T.ptr])(provider, ptr(topLevel), ptr(browserKind), into));
    const shown = given("QueryActiveShellView", (into) => method(browser, 15, [T.ptr])(browser, into));
    const dispatch = identifier("00020400-0000-0000-C000-000000000046");
    const background = given("GetItemObject", (into) => method(shown, 15, [T.u32, T.ptr, T.ptr])(shown, 0, ptr(dispatch), into));
    const folder = as(background, "E7A1AF80-4D96-11CF-960C-0080C7F4EE85");
    const application = given("get_Application", (into) => method(folder, 7, [T.ptr])(folder, into));
    const shell = as(application, "A4C6892C-3BA9-11D2-9DEA-00C04FB16162");
    const [line, home, open, normal] = [variant(8, text(args.join(" "))), variant(8, text(directory)), variant(8, text("open")), variant(3, 10n)];
    succeeded(method(shell, 31, [T.u64, T.ptr, T.ptr, T.ptr, T.ptr])(shell, text(executable), ptr(line), ptr(home), ptr(open), ptr(normal)), "ShellExecute");
  } finally {
    for (const object of objects.reverse()) method(object, 2, [])(object);
    for (const allocated of texts) automation.SysFreeString(allocated);
  }
};

export const startWithoutHandles = (executable: string, args: ReadonlyArray<string>, directory: string) => {
  if (!require("node:fs").existsSync(executable)) throw new Error(`${executable} is missing`);
  const from = performance.now();
  const told = (way: string) => require("node:fs").appendFileSync(`${process.env["TEMP"] ?? "."}\\\\probe-ways.txt`, `${way} after ${Math.round(performance.now() - from)} ms\\n`);
  try {
    throughExplorer(executable, args, directory);
    told("explorer");
  } catch (error) {
    startByItself(executable, args, directory);
    told(`by itself, ${error}`);
  }
};

''' + s[at:]
open(p, "w", encoding="utf8", newline="\n").write(s)
