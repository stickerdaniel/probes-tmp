Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]
$all = [System.Windows.Automation.Condition]::TrueCondition
function Windows-Now { $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $all) }
function Dump($label) {
  Write-Output "== $label"
  foreach ($w in Windows-Now) {
    $p = (Get-Process -Id $w.Current.ProcessId -ErrorAction SilentlyContinue).Name
    Write-Output "WINDOW [$p] [$($w.Current.ClassName)] [$($w.Current.Name)]"
    if ($p -in "explorer", "smartscreen" -and $w.Current.ClassName -notin "Shell_TrayWnd", "Progman") {
      foreach ($e in $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, $all)) {
        if ($e.Current.Name) { Write-Output "  $($e.Current.ControlType.ProgrammaticName) | $($e.Current.Name)" }
      }
    }
  }
}
function Press($name) {
  $c = New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, $name)
  foreach ($w in Windows-Now) {
    foreach ($e in $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, $c)) {
      $i = $null
      if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$i)) { $i.Invoke(); Write-Output "RESULT pressed $name"; return }
    }
  }
  Write-Output "RESULT no button $name"
}
Dump "before"
Get-Process WWAHost, UserOOBEBroker, CloudExperienceHost* -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 3
$setup = Get-ChildItem "$env:PACKAGE" -Recurse -Filter *-setup.exe | Select-Object -First 1
$copy = "$env:USERPROFILE\Downloads\$($setup.Name)"
New-Item -ItemType Directory -Force "$env:USERPROFILE\Downloads" | Out-Null
Copy-Item $setup.FullName $copy
Set-Content -Path $copy -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3"
explorer.exe $copy
Start-Sleep 12
Dump "warning"
& "$PSScriptRoot\shot.ps1" "1-warning"
Press "More info"
Start-Sleep 3
Dump "more info"
& "$PSScriptRoot\shot.ps1" "2-more-info"
Press "Run anyway"
Start-Sleep 8
Dump "run anyway"
& "$PSScriptRoot\shot.ps1" "3-setup"
Get-Process | Where-Object { $_.Name -like "*OwnMCP*" } | Format-Table Name, Id
