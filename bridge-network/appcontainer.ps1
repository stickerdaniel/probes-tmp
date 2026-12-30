# usage: appcontainer.ps1 <none|internetClient> <program> <args...>; starts the program in an AppContainer with this process's pipes.
param([string]$Capability, [string]$Program, [Parameter(ValueFromRemainingArguments = $true)][string[]]$Rest)
Add-Type -TypeDefinition @'
using System; using System.ComponentModel; using System.Runtime.InteropServices;
public static class Box {
  [StructLayout(LayoutKind.Sequential)] struct SidAttributes { public IntPtr Sid; public uint Attributes; }
  [StructLayout(LayoutKind.Sequential)] struct Capabilities { public IntPtr Sid; public IntPtr List; public uint Count; public uint Reserved; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Startup { public int cb; public string a, b, c; public int d, e, f, g, h, i, j, flags; public short k, l; public IntPtr m, input, output, error; public IntPtr attributes; }
  [StructLayout(LayoutKind.Sequential)] struct Made { public IntPtr process, thread; public int pid, tid; }
  [DllImport("userenv.dll", CharSet = CharSet.Unicode)] static extern int CreateAppContainerProfile(string name, string title, string text, IntPtr caps, uint count, out IntPtr sid);
  [DllImport("userenv.dll", CharSet = CharSet.Unicode)] static extern int DeriveAppContainerSidFromAppContainerName(string name, out IntPtr sid);
  [DllImport("userenv.dll", CharSet = CharSet.Unicode)] static extern int DeleteAppContainerProfile(string name);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool ConvertStringSidToSid(string text, out IntPtr sid);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr kind, IntPtr value, IntPtr size, IntPtr a, IntPtr b);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, string line, IntPtr a, IntPtr b, bool inherit, uint flags, IntPtr env, string dir, ref Startup start, out Made made);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, uint millis);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr handle, out uint code);
  [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int kind);
  [DllImport("kernel32.dll")] static extern bool SetHandleInformation(IntPtr handle, uint mask, uint flags);
  static void Check(bool ok) { if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error()); }
  public static int Run(bool network, string line, string dir) {
    string name = "probe.box." + Guid.NewGuid().ToString("N"); IntPtr sid;
    int made = CreateAppContainerProfile(name, name, name, IntPtr.Zero, 0, out sid);
    if (made != 0) throw new Win32Exception(made);
    try {
      var caps = new Capabilities { Sid = sid };
      if (network) {
        IntPtr client; Check(ConvertStringSidToSid("S-1-15-3-1", out client));
        caps.List = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(SidAttributes)));
        Marshal.StructureToPtr(new SidAttributes { Sid = client, Attributes = 4 }, caps.List, false); caps.Count = 1;
      }
      IntPtr held = Marshal.AllocHGlobal(Marshal.SizeOf(caps)); Marshal.StructureToPtr(caps, held, false);
      IntPtr size = IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size);
      IntPtr list = Marshal.AllocHGlobal(size); Check(InitializeProcThreadAttributeList(list, 1, 0, ref size));
      Check(UpdateProcThreadAttribute(list, 0, (IntPtr)0x20009, held, (IntPtr)Marshal.SizeOf(caps), IntPtr.Zero, IntPtr.Zero));
      var start = new Startup { flags = 0x100, input = GetStdHandle(-10), output = GetStdHandle(-11), error = GetStdHandle(-12), attributes = list };
      start.cb = Marshal.SizeOf(typeof(Startup));
      foreach (var handle in new[] { start.input, start.output, start.error }) SetHandleInformation(handle, 1, 1);
      Made process; Check(CreateProcess(null, line, IntPtr.Zero, IntPtr.Zero, true, 0x80000, IntPtr.Zero, dir, ref start, out process));
      WaitForSingleObject(process.process, 40000); uint code; GetExitCodeProcess(process.process, out code); return (int)code;
    } finally { DeleteAppContainerProfile(name); }
  }
}
'@
$line = (@($Program) + $Rest | ForEach-Object { '"' + $_ + '"' }) -join ' '
exit [Box]::Run($Capability -eq 'internetClient', $line, (Split-Path $Program))
