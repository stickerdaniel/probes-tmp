if ($env:GITHUB_ACTIONS -ne 'true') { throw 'hosted runner alone' }
Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 1
foreach ($folder in "$env:LOCALAPPDATA\OwnMCP", 'C:\OwnMCP-second') { if (Test-Path $folder) { Remove-Item $folder -Recurse -Force } }
foreach ($key in 'HKCU:\Software\ownmcp', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OwnMCP', 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\dev.ownmcp.companion') { if (Test-Path $key) { Remove-Item $key -Recurse -Force; "removed $key" } }
exit 0
