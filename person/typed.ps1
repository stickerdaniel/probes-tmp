param([string]$Url)
$ErrorActionPreference = 'Stop'
$rule = [pscustomobject]@{ scheme = 'http'; hosts = @() }
function Page-Of { 'another' }
. "$PSScriptRoot\window.ps1"
$folder = "$env:TEMP\ownmcp-typed-$([guid]::NewGuid().ToString('N'))"
$chrome = Start-Process 'C:\Program Files\Google\Chrome\Application\chrome.exe' -PassThru -ArgumentList "--user-data-dir=$folder", '--no-first-run', '--no-default-browser-check', '--new-window'
$rule | Add-Member process $chrome.Id -Force
try {
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 500; $window = Chrome-Window; if ($window) { $edit = Address-Of $window; if ($edit) { break } } }
  Start-Sleep -Seconds 3
  Write-Into @{ window = $window } $edit $Url
  [Keys]::Press(13)
  'TYPED the address into an ordinary Chrome'
  Start-Sleep -Seconds 25
} catch { "TYPED stopped: $($_.Exception.Message)" } finally {
  $ErrorActionPreference = 'Continue'
  cmd.exe /c "taskkill /T /F /PID $($chrome.Id) >nul 2>&1"
}
