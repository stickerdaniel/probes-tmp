New-Item -ItemType Directory -Force C:\run | Out-Null
foreach ($one in @(@('ownmcp-rehearse', 'C:\run\rehearse.cmd'), @('ownmcp-type', 'C:\run\type.cmd'), @('ownmcp-mailbox', 'C:\run\mailbox.cmd'))) { schtasks /create /f /tn $one[0] /tr "conhost.exe --headless cmd.exe /c $($one[1])" /sc once /st 00:00 /ru ownmcp /it /rl limited 2>$null | Out-Null }
auditpol /set /subcategory:"{0CCE922B-69AE-11D9-BED3-505054503030}" /success:enable | Out-Null
reg add HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Audit /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f | Out-Null
reg add HKLM\SOFTWARE\Policies\Microsoft\Windows\PowerShell\ScriptBlockLogging /v EnableScriptBlockLogging /t REG_DWORD /d 1 /f | Out-Null
wevtutil sl Security /ms:134217728
wevtutil sl Microsoft-Windows-PowerShell/Operational /ms:134217728
(schtasks /query /fo csv /nh | Select-String ownmcp).Count
