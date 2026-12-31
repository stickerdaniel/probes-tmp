param($setup, $out)
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'hosted runner alone' }
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class Win {
  public struct Rect { public int L, T, R, B; }
  delegate bool Each(IntPtr w, IntPtr n);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, Each e, IntPtr n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr w);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr w, int id);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr w, out Rect r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr w, IntPtr dc, uint flags);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr w, StringBuilder b, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr w, StringBuilder b, int n);
  public static string Title(IntPtr w) { var b = new StringBuilder(300); GetWindowTextW(w, b, 300); return b.ToString(); }
  public static IntPtr Setup() { var f = IntPtr.Zero; EnumWindows((w, n) => { var b = new StringBuilder(100); GetClassNameW(w, b, 100); if (f == IntPtr.Zero && IsWindowVisible(w) && b.ToString() == "#32770" && Title(w).StartsWith("OwnMCP")) f = w; return true; }, IntPtr.Zero); return f; }
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr w, uint m, IntPtr a, IntPtr b);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr w, uint m, IntPtr a, StringBuilder b, uint f, uint t, out IntPtr r);
  public static string Text(IntPtr w) { var b = new StringBuilder(1000); IntPtr r; SendMessageTimeoutW(w, 13, (IntPtr)1000, b, 2, 1000, out r); return b.ToString().Replace("\r", " ").Replace("\n", " "); }
  public static string[] Texts(IntPtr p) { var l = new List<string>(); EnumChildWindows(p, (w, n) => { if (IsWindowVisible(w)) { var t = Text(w); if (t != "") l.Add(t); } return true; }, IntPtr.Zero); return l.ToArray(); }
}
'@

function Save($name) {
  Start-Sleep 1
  $w = [Win]::Setup()
  if ($w -eq [IntPtr]::Zero) { Write-Host "::error title=$name::no window"; $script:bad = $true; return }
  $r = New-Object Win+Rect; $null = [Win]::GetWindowRect($w, [ref]$r)
  $b = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [System.Drawing.Graphics]::FromImage($b); $dc = $g.GetHdc(); $null = [Win]::PrintWindow($w, $dc, 2); $g.ReleaseHdc($dc); $b.Save("$out\$name.png")
  Write-Host "::notice title=$name::$(([Win]::Texts($w) -join ' / ') -replace 'x{20,}', 'x..x')"
}
function Through($arguments, $name) {
  $p = if ($arguments) { Start-Process $setup $arguments -PassThru } else { Start-Process $setup -PassThru }
  $end = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $end -and -not $p.HasExited) {
    Start-Sleep -Milliseconds 600
    $w = [Win]::Setup()
    if ($w -eq [IntPtr]::Zero) { continue }
    $next = [Win]::GetDlgItem($w, 1)
    if (([Win]::Texts($w) -join ' ') -match 'Aborted|Finish|is open') { break }
    if ([Win]::IsWindowEnabled($next)) { $null = [Win]::PostMessageW($next, 0xF5, [IntPtr]::Zero, [IntPtr]::Zero) }
  }
  Save $name
  $w = [Win]::Setup()
  if ($w -ne [IntPtr]::Zero) { $null = [Win]::PostMessageW($w, 0x0111, [IntPtr]2, [Win]::GetDlgItem($w, 2)) }
  if (-not $p.WaitForExit(20000)) { Write-Host "::warning title=$name::ended by force"; $p.Kill(); $p.WaitForExit() }
}
$bad = $false
$null = New-Item -ItemType Directory -Force $out
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OwnMCP'
$usual = "$env:LOCALAPPDATA\OwnMCP"
Through ('/D=' + 'C:\'.PadRight(141, 'x')) 'folder-141'
Start-Process $setup "/S /D=$usual" -Wait
Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 1
$held = [IO.File]::Open("$usual\ownmcp-stdio.exe", 'Open', 'Read', 'Read')
Set-ItemProperty $key -Name DisplayVersion -Value '0.0.1'
Through $null 'held-file'
$held.Close()
$app = Start-Process "$usual\ownmcp-desktop.exe" -PassThru
Start-Sleep 5
Through $null 'app-is-open'
Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
$lock = [IO.File]::Open("$env:LOCALAPPDATA\OwnMCP-setup.lock", 'OpenOrCreate', 'ReadWrite', 'None')
$p = Start-Process $setup -PassThru
Start-Sleep 5
Save 'another-setup'
$null = [Win]::PostMessageW([Win]::Setup(), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
$null = $p.WaitForExit(20000)
$lock.Close()
Set-ItemProperty $key -Name DisplayVersion -Value '0.2.0'
$p = Start-Process $setup -PassThru
Start-Sleep 5
Save 'refusal'
$null = [Win]::PostMessageW([Win]::Setup(), 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
$null = $p.WaitForExit(20000)
Start-Process "$usual\uninstall.exe" /S -Wait
if ($bad) { exit 1 }
