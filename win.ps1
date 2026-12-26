$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force shots | Out-Null
$family = "$env:LOCALAPPDATA\Packages\Claude_pzs8sxrjxfjjc"
Write-Output "RESULT before the installation: package folder $(Test-Path $family), exe $(Test-Path "$env:LOCALAPPDATA\AnthropicClaude\claude.exe")"
$file = "$env:RUNNER_TEMP\claude.$env:KIND"
curl.exe -fsSL -o $file $env:CLAUDE_URL
$sum = (Get-FileHash $file -Algorithm SHA256).Hash
Write-Output "RESULT claude $env:CLAUDE_VERSION $env:KIND sha256 $sum"
if ($sum -ne $env:CLAUDE_SHA) { exit 1 }
if ($env:KIND -eq 'msix') { Add-AppxPackage -Path $file } else { Start-Process $file -ArgumentList '--silent' -Wait }
Write-Output "RESULT after the installation: package folder $(Test-Path $family), exe $(Test-Path "$env:LOCALAPPDATA\AnthropicClaude\claude.exe"), command $(@(Get-Item "$env:LOCALAPPDATA\Microsoft\WindowsApps\Claude_pzs8sxrjxfjjc\claude-desktop.exe" -Force -ErrorAction SilentlyContinue).Count)"
Push-Location handover; cargo build --quiet; Pop-Location
$hand = "$PWD\handover\target\debug\handover.exe"
$engine = "$env:LOCALAPPDATA\Own MCP probe"; New-Item -ItemType Directory -Force "$engine\claude" | Out-Null
$bundle = "$engine\claude\OwnMCP.mcpb"; $held = "$env:RUNNER_TEMP\held.txt"
python bundle.py "$env:RUNNER_TEMP\OwnMCP.mcpb"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
function Shot($name) {
  $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $image = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
  $image.Save("$PWD\shots\$name.png")
}
function Claudes { Get-Process claude -ErrorAction SilentlyContinue }
function Words($label) {
  $all = [System.Windows.Automation.Condition]::TrueCondition
  $ids = @((Claudes).Id)
  foreach ($window in [System.Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all) | Where-Object { $ids -contains $_.Current.ProcessId }) {
    Write-Output "WORDS $label window '$($window.Current.Name)'"
    $window.FindAll('Descendants', $all) | Where-Object { $_.Current.Name } | ForEach-Object { "  $($_.Current.ControlType.ProgrammaticName -replace 'ControlType.', ''): $($_.Current.Name)" } | Select-Object -Unique -First 40
  }
}
function Logs($label) {
  $places = "$env:APPDATA\Claude", "$env:LOCALAPPDATA\Claude", "$family\LocalCache"
  Get-ChildItem $places -Recurse -Filter *.log -ErrorAction SilentlyContinue | ForEach-Object {
    $lines = @(Select-String -Path $_.FullName -Pattern 'mcpb|dxt|Extension file|preview' | Where-Object Line -notmatch 'token|cookie|secret')
    Write-Output "LOG $label $($_.FullName) $($_.Length) bytes, $($lines.Count) lines"
    $lines | Select-Object -Last 12 | ForEach-Object { "  $($_.Line.Substring(0, [Math]::Min(300, $_.Line.Length)))" }
  }
}
function Hand($label, $keep, $wait) {
  $running = @(Claudes).Count
  Copy-Item "$env:RUNNER_TEMP\OwnMCP.mcpb" $bundle -Force
  $parent = Start-Process $hand -ArgumentList 'open', "`"$engine`"", "`"$env:LOCALAPPDATA`"", "`"$held`"" -PassThru -NoNewWindow -Wait:$false
  $parent.WaitForExit(20000) | Out-Null
  if (-not $keep) { Remove-Item $bundle -Force }
  Start-Sleep 3
  $free = try { $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 47811); $listener.Start(); $listener.Stop(); $true } catch { $false }
  $loose = try { [System.IO.File]::Open($held, 'Open', 'ReadWrite', 'None').Dispose(); $true } catch { $false }
  Start-Sleep $wait
  Write-Output "RESULT $label, file $(if ($keep) { 'there' } else { 'deleted' }): claude processes before $running, after $(@(Claudes).Count), parent ended $($parent.HasExited), port free $free, held file free $loose, paths $(@((Claudes).Path | Select-Object -Unique) -join ', ')"
  Shot $label; Words $label; Logs $label
}
function Close { Claudes | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 4 }
Hand 'closed-deleted' $false 25
Hand 'open-deleted' $false 10
Close
Hand 'closed-there' $true 25
Hand 'open-there' $true 10
Copy-Item "$env:RUNNER_TEMP\OwnMCP.mcpb" $bundle -Force
& $hand show $engine $env:LOCALAPPDATA $held
Start-Sleep 5; Shot 'show'
(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { Write-Output "RESULT folder window $($_.LocationURL) selected $(@($_.Document.SelectedItems() | ForEach-Object { $_.Path }) -join ', ')" }
Get-ChildItem "$env:APPDATA\Claude", "$family\LocalCache\Roaming\Claude" -ErrorAction SilentlyContinue | ForEach-Object { "DATA $($_.FullName)" }
Close
if ($env:KIND -eq 'msix') { Get-AppxPackage *Claude* | Remove-AppxPackage; Start-Sleep 5; Write-Output "RESULT after the removal: package folder $(Test-Path $family)" }
exit 0
