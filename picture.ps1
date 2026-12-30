param($setup, $out)
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Win {
  public struct Rect { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr w, out Rect r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr w, IntPtr dc, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr w, uint m, IntPtr a, IntPtr b);
}
'@
Start-Process $setup /S -Wait
Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OwnMCP' -Name DisplayVersion -Value '0.2.0'
$p = Start-Process $setup -PassThru
Start-Sleep 5
$w = [Win]::FindWindowW('#32770', 'OwnMCP Setup')
$r = New-Object Win+Rect
$null = [Win]::GetWindowRect($w, [ref]$r)
$b = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
$g = [System.Drawing.Graphics]::FromImage($b)
$dc = $g.GetHdc(); $null = [Win]::PrintWindow($w, $dc, 2); $g.ReleaseHdc($dc)
$b.Save($out)
$null = [Win]::PostMessageW($w, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
$p.WaitForExit(20000)
"exit $($p.ExitCode), window $w, $($r.R - $r.L) x $($r.B - $r.T)"
Start-Process "$env:LOCALAPPDATA\OwnMCP\uninstall.exe" /S -Wait
