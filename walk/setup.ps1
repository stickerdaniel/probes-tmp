param($setup, $out)
$here = Split-Path $MyInvocation.MyCommand.Path
$begun = Get-Date
$p = Start-Process $setup -PassThru
$pattern = [IO.Path]::GetFileNameWithoutExtension($setup)
$log = "$out\setup.txt"
"started $setup" | Set-Content $log
function Page($n) {
  & "$here\shot.ps1" "$out\setup-$n.png"
  $texts = @(Get-Content "$out\setup-$n.txt" -ErrorAction SilentlyContinue)
  "--- page $n after $([int]((Get-Date) - $begun).TotalMilliseconds) ms" | Add-Content $log
  $texts | Add-Content $log
  return $texts
}
Start-Sleep 4
for ($n = 1; $n -le 40 -and -not $p.HasExited; $n++) {
  & "$here\press.ps1" $pattern $null "$out\setup-$n.txt" | Add-Content $log
  $texts = Page $n
  $run = $texts | Where-Object { $_ -like '* | *Run OwnMCP*' } | Select-Object -First 1
  if ($run) {
    & "$here\press.ps1" $pattern ($run -replace '^.*? \| ', '') "$out\setup-$n-box.txt" | Add-Content $log
    Start-Sleep 1
    & "$here\shot.ps1" "$out\setup-$n-unticked.png"
  }
  $button = foreach ($b in 'Finish', '&Finish', 'Install', '&Install', 'I Agree', 'I &Agree', 'Next >', '&Next >', 'OK') { if (@($texts | Where-Object { $_ -like "ControlType.* | $b" }).Count) { $b; break } }
  if ($button) { & "$here\press.ps1" $pattern $button "$out\setup-$n-press.txt" | Add-Content $log }
  Start-Sleep 2
}
"exited $($p.HasExited) after $([int]((Get-Date) - $begun).TotalSeconds) s" | Add-Content $log
if (-not $p.HasExited) { $p.Kill() }
Get-Content $log
if (-not (Test-Path "$env:LOCALAPPDATA\OwnMCP\ownmcp.exe")) {
  "The setup did not finish through its windows. The silent setup follows." | Tee-Object -Append $log
  Start-Process $setup -ArgumentList '/S' -Wait
}
Get-ChildItem -Recurse "$env:LOCALAPPDATA\OwnMCP" | Select-Object -ExpandProperty FullName
