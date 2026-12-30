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
$told = @()
foreach ($length in 140, 141) {
  Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
  foreach ($key in 'HKCU:\Software\Example', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OwnMCP') { if (Test-Path $key) { Remove-Item $key -Recurse -Force } }
  $base = "$env:RUNNER_TEMP\h"
  $folder = "$base\" + ('x' * ($length - $base.Length - 1))
  $p = Start-Process $setup "/D=$folder" -PassThru
  $seen = [Collections.Generic.List[string]]::new()
  $end = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $end -and -not $p.HasExited) {
    Start-Sleep -Milliseconds 600
    $w = [Win]::Setup()
    if ($w -eq [IntPtr]::Zero) { continue }
    $text = (@([Win]::Title($w)) + [Win]::Texts($w)) -join ' / '
    if (-not $seen.Contains($text)) { $seen.Add($text) }
    $next = [Win]::GetDlgItem($w, 1)
    if ($text -match 'too long|Finish') { break }
    if ([Win]::IsWindowEnabled($next)) { $null = [Win]::PostMessageW($next, 0xF5, [IntPtr]::Zero, [IntPtr]::Zero) }
  }
  Start-Sleep 1
  $w = [Win]::Setup()
  if ($w -ne [IntPtr]::Zero) {
    $r = New-Object Win+Rect; $null = [Win]::GetWindowRect($w, [ref]$r)
    $b = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
    $g = [System.Drawing.Graphics]::FromImage($b); $dc = $g.GetHdc(); $null = [Win]::PrintWindow($w, $dc, 2); $g.ReleaseHdc($dc); $b.Save("$out\folder-$length.png")
  }
  $files = @(Get-ChildItem $folder -Recurse -File -ErrorAction SilentlyContinue).Count
  $last = ($seen | Select-Object -Last 1) -replace 'x{20,}', 'x..x'
  $told += "HAND $($folder.Length) files $files pages $($seen.Count) last: $last"
  if (-not $p.HasExited) { $p.Kill() }
  Start-Sleep 1
}
$told | ForEach-Object { Write-Host $_ }
$good = $told.Count -eq 2 -and $told[0] -match '^HAND 140 files [1-9]' -and $told[0] -match 'Finish' -and $told[1] -match '^HAND 141 files 0 ' -and $told[1] -match 'too long'
if (-not $good) { Write-Host '::error title=first installation by hand::not as wanted' }
Write-Host "::notice title=first installation by hand::$(($told -join "`n") -replace '%', '%25' -replace "`r", '%0D' -replace "`n", '%0A')"
if (-not $good) { exit 1 }
