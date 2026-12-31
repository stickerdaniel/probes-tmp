param($what, $value)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Win {
  public struct Rect { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr w, out Rect r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr w, IntPtr dc, uint flags);
}
'@
$null = [Win]::SetProcessDPIAware()
$A = [Windows.Automation.AutomationElement]
$window = $null
foreach ($id in (Get-Process ownmcp-desktop).Id) {
  $its = [Windows.Automation.PropertyCondition]::new($A::ProcessIdProperty, $id)
  foreach ($one in $A::RootElement.FindAll('Children', $its)) { if ($one.Current.Name -eq 'OwnMCP' -and $one.Current.BoundingRectangle.Width -gt 200) { $window = $one } }
}
if (-not $window) { throw 'no window of OwnMCP' }
if ($what -eq 'picture') {
  $w = [IntPtr]$window.Current.NativeWindowHandle
  $r = New-Object Win+Rect; $null = [Win]::GetWindowRect($w, [ref]$r)
  $b = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [System.Drawing.Graphics]::FromImage($b); $dc = $g.GetHdc(); $null = [Win]::PrintWindow($w, $dc, 2); $g.ReleaseHdc($dc); $b.Save($value)
  exit 0
}
foreach ($one in $window.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) {
  $now = $one.Current
  if (-not $now.Name -or $now.IsOffscreen) { continue }
  $box = $now.BoundingRectangle
  $row = [ordered]@{ role = $now.ControlType.ProgrammaticName -replace '^ControlType\.', ''; text = $now.Name; box = @($box.X, $box.Y, $box.Width, $box.Height) } | ConvertTo-Json -Compress
  if ($what -eq 'read') { $row }
  elseif ($now.Name -eq $value -and $row -match '"role":"(Button|Hyperlink)"') { $one.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); "pressed $row"; exit 0 }
}
if ($what -eq 'press') { throw "no button $value" }
