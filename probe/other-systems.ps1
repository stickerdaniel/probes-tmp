cmdkey /generic:ownmcp-probe /user:probe /pass:00112233 | Out-Null
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class Cred {
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CredReadW(string target, int type, int flags, out IntPtr credential);
  public static string Read(string target) {
    IntPtr found;
    if (!CredReadW(target, 1, 0, out found)) return "error " + Marshal.GetLastWin32Error();
    int size = Marshal.ReadInt32(found, 32);
    return Marshal.PtrToStringUni(Marshal.ReadIntPtr(found, 40), size / 2);
  }
}
"@
"written by cmdkey.exe, read by $((Get-Process -Id $PID).ProcessName): $([Cred]::Read('ownmcp-probe'))"
"control, a name nobody wrote: $([Cred]::Read('ownmcp-absent'))"
cmdkey /delete:ownmcp-probe | Out-Null
