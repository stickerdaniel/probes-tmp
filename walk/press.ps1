param($process, $name, $file)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);'
$root = [System.Windows.Automation.AutomationElement]::RootElement
$ids = @(Get-Process | Where-Object { $_.ProcessName -like $process } | ForEach-Object Id)
$all = $root.FindAll('Children', [System.Windows.Automation.Condition]::TrueCondition) | Where-Object { $ids -contains $_.Current.ProcessId }
$texts = @()
foreach ($w in $all) {
  foreach ($e in $w.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition)) {
    $texts += "$($e.Current.ControlType.ProgrammaticName) | $($e.Current.Name)"
    if ($name -and $e.Current.Name -eq $name -and -not $done) {
      $r = $e.Current.BoundingRectangle
      [W.U]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) | Out-Null
      [W.U]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [W.U]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
      $done = $true
    }
  }
}
$texts | Set-Content -Encoding utf8 $file
Write-Output "windows $(@($all).Count), pressed '$name': $([bool]$done)"
