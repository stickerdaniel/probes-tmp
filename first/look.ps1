param($out)
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class All {
  delegate bool Each(IntPtr w, IntPtr n);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr n);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, Each e, IntPtr n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr w);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr w);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr w, StringBuilder b, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr w, StringBuilder b, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr w, uint m, IntPtr a, StringBuilder b, uint f, uint t, out IntPtr r);
  static string Of(IntPtr w) { var c = new StringBuilder(200); GetClassNameW(w, c, 200); var t = new StringBuilder(300); IntPtr r; SendMessageTimeoutW(w, 13, (IntPtr)300, t, 2, 500, out r); return c + "|" + t.ToString().Replace("\r", "").Replace("\n", " ") + "|" + (IsWindowVisible(w) ? "V" : "h") + (IsWindowEnabled(w) ? "E" : "d"); }
  public static string[] List(uint pid) { var l = new List<string>(); EnumWindows((w, n) => { uint p; GetWindowThreadProcessId(w, out p); if (p == pid) { l.Add("W " + Of(w)); EnumChildWindows(w, (c, m) => { if (IsWindowVisible(c)) l.Add("  " + GetDlgCtrlID(c) + " " + Of(c)); return true; }, IntPtr.Zero); } return true; }, IntPtr.Zero); return l.ToArray(); }
}
'@
$last = $null; $n = 0; $began = Get-Date
while ($true) {
  $found = Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'setup-(today|draft|older)|^ownmcp|^Au_' }
  $text = ($found | ForEach-Object { "P $($_.Name) $($_.ProcessId)"; [All]::List($_.ProcessId) }) -join "`n"
  if ($null -eq $last -or $text -ne $last) {
    $last = $text; $n++
    "=== $((Get-Date).ToUniversalTime().ToString('HH:mm:ss.fff'))`n$text" | Add-Content "$out\windows.txt" -Encoding utf8
    if ($n -le 40) { try { $b = [Drawing.Bitmap]::new(1024, 768); $g = [Drawing.Graphics]::FromImage($b); $g.CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save("$out\$('{0:d2}' -f $n).png"); $g.Dispose(); $b.Dispose() } catch {} }
  }
  Start-Sleep -Milliseconds 400
}
