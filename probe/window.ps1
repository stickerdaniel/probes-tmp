param([string]$Setup)
Start-Process $Setup -ArgumentList '/S' -Wait
$app = "$env:LOCALAPPDATA\OwnMCP\ownmcp-desktop.exe"
$key = 'HKLM:\Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
function Look($name) {
  $p = Start-Process $app -PassThru -RedirectStandardError "$env:RUNNER_TEMP\$name.txt"
  $answer = $null
  foreach ($i in 1..25) { Start-Sleep 1; try { $answer = (Invoke-WebRequest http://127.0.0.1:9333/json/version -TimeoutSec 2).Content; break } catch { $answer = $_.Exception.Message } }
  "== $name after $i s: $answer"
  Get-Content "$env:RUNNER_TEMP\$name.txt"
  Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.CommandLine }
  Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -eq 9333 | Format-List LocalAddress, OwningProcess
  taskkill /F /T /IM ownmcp-desktop.exe | Out-Null
  taskkill /F /T /IM ownmcp-engine.exe 2>&1 | Out-Null
  Start-Sleep 3
}
Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' | Select-Object pv
whoami /groups | Select-String 'Mandatory'
Look 'plain'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9333'
Look 'environment'
Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
New-Item $key -Force | Out-Null
New-ItemProperty $key -Name 'ownmcp-desktop.exe' -Value '--remote-debugging-port=9333' -Force | Out-Null
Look 'policy'
