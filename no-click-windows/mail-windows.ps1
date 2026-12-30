param([string]$script, [string]$log, [string]$state = 'chosen')
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$folder = Join-Path $env:RUNNER_TEMP 'probe-mail'
New-Item -Force -ItemType Directory $folder | Out-Null
$program = Join-Path $folder 'probe-mail.exe'
if (-not (Test-Path $program)) { bun build --compile --windows-hide-console $script --outfile $program | Out-Null }
if (-not (Test-Path $program)) { Write-Host 'CONTROL FAILED: the mail program did not compile'; exit 1 }
$command = '"' + $program + '" handler "' + $log + '" "%1"'

function Classes([string]$name, [string]$label) {
  reg.exe add "HKCU\Software\Classes\$name" /ve /d $label /f | Out-Null
  reg.exe add "HKCU\Software\Classes\$name" /v 'URL Protocol' /d '' /f | Out-Null
  New-Item -Force "HKCU:\Software\Classes\$name\shell\open\command" | Out-Null
  Set-ItemProperty "HKCU:\Software\Classes\$name\shell\open\command" -Name '(default)' -Value $command
}
function Asking { @(Get-Process OpenWith -ErrorAction SilentlyContinue) }
function Control([string]$form, [string]$scheme, [bool]$keep = $false) {
  Asking | Stop-Process -Force
  Remove-Item $log -ErrorAction SilentlyContinue
  try { Start-Process "${scheme}:proof" } catch { Write-Host "Start-Process: $_" }
  for ($i = 0; $i -lt 20 -and -not (Test-Path $log); $i++) { Start-Sleep -Milliseconds 500 }
  $started = Test-Path $log
  $told = if ($started) { "STARTED ($(Get-Content $log))" } else { 'not started' }
  Write-Host "CONTROL without Chrome, ${form}, ${scheme}: program $told, Windows asks: $(if ((Asking).Count) { 'yes' } else { 'no' })"
  if ($started) { Start-Sleep 7 }
  if (-not $keep) { Asking | Stop-Process -Force }
  return $started
}
function Elements {
  foreach ($process in Asking) {
    $mine = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $process.Id)
    foreach ($window in [System.Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $mine)) {
      foreach ($element in $window.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition)) { $element }
    }
  }
}
function Show([string]$when) {
  foreach ($element in Elements) { Write-Host "QUESTION ${when}: $($element.Current.ControlType.ProgrammaticName) '$($element.Current.Name)' enabled=$($element.Current.IsEnabled) $($element.Current.BoundingRectangle)" }
}
function Press([string]$name, [string[]]$kinds) {
  foreach ($element in Elements) {
    if ($element.Current.Name -notlike $name -or $element.Current.ControlType.ProgrammaticName -notin $kinds) { continue }
    try { $element.GetCurrentPattern([System.Windows.Automation.ScrollItemPattern]::Pattern).ScrollIntoView(); Start-Sleep -Milliseconds 400 } catch { }
    $box = $element.Current.BoundingRectangle
    Write-Host "QUESTION answered with a click on '$($element.Current.Name)' at $box"
    bun $script click ([int]($box.X + $box.Width / 2)) ([int]($box.Y + $box.Height / 2))
    Start-Sleep 1
    return $true
  }
  Write-Host "QUESTION has no '$name'"
  return $false
}

foreach ($scheme in 'mailto', 'tel', 'ownmcp-probe') { Classes $scheme "URL:$scheme" }
if ($state -eq 'asking') {
  $started = Control 'classes' 'mailto' $true
  $asks = (Asking).Count -gt 0
  Asking | Stop-Process -Force
  Remove-Item $log, "$log.keys" -ErrorAction SilentlyContinue
  if ($started -or -not $asks) { Write-Host 'CONTROL FAILED: Windows does not ask here'; exit 1 }
  Write-Host 'CONTROL PASSED: without Chrome Windows asks which program opens mailto'
  exit 0
}
if ($state -eq 'own') {
  $works = Control 'classes, our exe as the only program' 'ownmcp-probe'
  Control 'classes, our exe as the only program' 'tel' | Out-Null
  Remove-Item $log, "$log.keys" -ErrorAction SilentlyContinue
  if (-not $works) { Write-Host 'CONTROL FAILED: ownmcp-probe starts no program without Chrome'; exit 1 }
  Write-Host 'CONTROL PASSED for ownmcp-probe'
  exit 0
}
Classes 'OwnmcpProbe.Mail' 'URL:Probe Mail'
New-Item -Force 'HKCU:\Software\Classes\OwnmcpProbe.Mail\Application' | Out-Null
Set-ItemProperty 'HKCU:\Software\Classes\OwnmcpProbe.Mail\Application' -Name ApplicationName -Value 'Probe Mail'
$capabilities = 'HKCU\Software\OwnmcpProbe\Capabilities'
reg.exe add $capabilities /v ApplicationName /d 'Probe Mail' /f | Out-Null
reg.exe add $capabilities /v ApplicationDescription /d 'Probe Mail' /f | Out-Null
foreach ($scheme in 'mailto', 'tel') { reg.exe add "$capabilities\UrlAssociations" /v $scheme /d 'OwnmcpProbe.Mail' /f | Out-Null }
reg.exe add 'HKCU\Software\RegisteredApplications' /v OwnmcpProbe /d 'Software\OwnmcpProbe\Capabilities' /f | Out-Null
$works = Control 'capabilities' 'mailto' $true
if (-not $works) {
  bun $script clear
  Start-Sleep 1
  Show 'before the answer'
  foreach ($name in 'Probe Mail*', 'probe-mail*') {
    if (Press $name 'ControlType.ListItem', 'ControlType.Button', 'ControlType.Text', 'ControlType.DataItem') { break }
  }
  Show 'after the choice'
  $answered = Press 'Always*' 'ControlType.Button', 'ControlType.CheckBox'
  Start-Sleep 9
  $choice = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\mailto\UserChoice' -ErrorAction SilentlyContinue
  Write-Host "chosen for mailto now: $($choice.ProgId)"
  $works = Control 'chosen in the question of Windows' 'mailto'
}
Remove-Item $log, "$log.keys" -ErrorAction SilentlyContinue
if (-not $works) { Write-Host 'CONTROL FAILED: mailto starts no program without Chrome'; exit 1 }
Write-Host 'CONTROL PASSED for mailto'
exit 0
