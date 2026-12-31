param([string]$step)
$folder = "$env:LOCALAPPDATA\OwnMCP"
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$log = "C:\round\temp\$step.log"
function Note($text) { $line = "$((Get-Date).ToUniversalTime().ToString('HH:mm:ss.fff'))Z $text"; [IO.File]::AppendAllText($log, "$line`r`n") }
function Setup($version, $flags) {
  $file = (Get-ChildItem "C:\round\OwnMCP_$($version)_x64-setup.exe").FullName
  Note "setup $version $flags"
  Start-Process $file -ArgumentList $flags -PassThru
}
function Waited($what, $seconds, [scriptblock]$holds) {
  $end = (Get-Date).AddSeconds($seconds)
  while (-not (& $holds)) { if ((Get-Date) -gt $end) { Note "NOT $what within $seconds s"; return $false }; Start-Sleep -Milliseconds 200 }
  Note "ok $what"; return $true
}
Remove-Item $log, 'C:\round\temp\held' -Force -ErrorAction SilentlyContinue
try {
  switch ($step) {
    'install' {
      if (Test-Path "$folder\uninstall.exe") { $gone = Start-Process "$folder\uninstall.exe" -ArgumentList '/S', "_?=$folder" -PassThru -Wait; Note "removed, exit $($gone.ExitCode)" }
      $setup = Setup '0.1.0' '/S'; $setup.WaitForExit(); Note "exit $($setup.ExitCode)"
      Start-Process "$folder\ownmcp-desktop.exe"
      Waited 'the app and its engine run' 90 { (Get-Process ownmcp-desktop, ownmcp-engine -ErrorAction SilentlyContinue).Count -ge 2 } | Out-Null
      Set-ItemProperty $run -Name OwnMCP -Value "$folder\ownmcp-desktop.exe --background"
      Note "open at login: $((Get-ItemProperty $run).OwnMCP)"
      Note "version $((Get-Item "$folder\ownmcp-desktop.exe").VersionInfo.FileVersion)"
    }
    'whole' {
      $setup = Setup '0.1.1' '/S /UPDATE /R /ARGS'; $setup.WaitForExit(); Note "exit $($setup.ExitCode)"
      Note "version $((Get-Item "$folder\ownmcp-desktop.exe").VersionInfo.FileVersion)"
    }
    { $_ -in 'restart', 'hold' } {
      $setup = Setup '0.1.1' '/S /UPDATE /R /ARGS'
      $held = $null
      while (-not $setup.HasExited) {
        if ([IO.Directory]::GetFiles($folder, 'ownmcp-put-back-*.cmd').Length -gt 0) {
          try { $held = [IO.File]::Open("$folder\ownmcp-new\ownmcp-engine.exe", 'Open', 'Read', 'None') } catch { Note "no hold: $_" }
          break
        }
      }
      if ($null -eq $held) { Note 'the setup was past the middle'; $setup.WaitForExit(); Note "exit $($setup.ExitCode)"; break }
      $end = (Get-Date).AddSeconds(3)
      while ((Test-Path "$folder\ownmcp-engine.exe") -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 5 }
      Note "held in the middle: $((Get-ChildItem $folder -File | ForEach-Object Name) -join ', ') | new: $((Get-ChildItem "$folder\ownmcp-new" -File | ForEach-Object Name) -join ', ')"
      if ($step -eq 'restart') { Note 'restart'; shutdown.exe /r /f /t 0 }
      [IO.File]::WriteAllText('C:\round\temp\held', 'held')
      Start-Sleep 30
      $held.Dispose(); $setup.WaitForExit(); Note "nobody stopped it, exit $($setup.ExitCode)"
    }
  }
} catch { Note "ERROR $_" }
Note 'end'
