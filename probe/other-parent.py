p = "packages/browser/windows.ts"
s = open(p, encoding="utf8").read()
s = s.replace('''  CloseDesktop: {''', '''  GetShellWindow: { args: [], returns: T.u64 },
  GetWindowThreadProcessId: { args: [T.u64, T.ptr], returns: T.u32 },
  CloseDesktop: {''', 1)
start = s.index("export const startWithoutHandles")
end = s.index("const makeDesktop")
s = s[:start] + '''const parentProcess = 0x00020000n;

const shellProcess = () => {
  const window = user.GetShellWindow();
  if (window === 0n) return undefined;
  const pid = view(4);
  user.GetWindowThreadProcessId(window, ptr(pid));
  const opened = kernel.OpenProcess(0x0080, 0, pid.getUint32(0, true));
  return opened ? BigInt(opened) : undefined;
};

export const startWithoutHandles = (executable: string, args: ReadonlyArray<string>, directory: string) => {
  const application = wide(executable);
  const command = wide([executable, ...args].map(quote).join(" "));
  const folder = wide(directory);
  const parent = shellProcess();
  const parents = BigUint64Array.of(parent ?? 0n);
  const size = view(8);
  kernel.InitializeProcThreadAttributeList(null, 1, 0, ptr(size));
  const attributes = Buffer.alloc(Number(handleAt(size)));
  check(kernel.InitializeProcThreadAttributeList(ptr(attributes), 1, 0, ptr(size)), "InitializeProcThreadAttributeList");
  const startup = view(112);
  startup.setUint32(0, 112, true);
  startup.setBigUint64(104, BigInt(ptr(attributes)), true);
  const info = view(24);
  try {
    if (parent !== undefined) check(kernel.UpdateProcThreadAttribute(ptr(attributes), 0, parentProcess, ptr(parents), 8n, null, null), "UpdateProcThreadAttribute parent");
    check(kernel.CreateProcessW(ptr(application), ptr(command), null, null, 0, detachedProcess | newProcessGroup | 0x00080000, null, ptr(folder), ptr(startup), ptr(info)), "CreateProcessW");
  } finally {
    kernel.DeleteProcThreadAttributeList(ptr(attributes));
    if (parent !== undefined) kernel.CloseHandle(parent);
  }
  kernel.CloseHandle(handleAt(info));
  kernel.CloseHandle(handleAt(info, 8));
};

''' + s[end:]
open(p, "w", encoding="utf8", newline="\n").write(s)
