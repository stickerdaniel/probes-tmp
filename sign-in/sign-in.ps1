$ErrorActionPreference = 'Continue'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'hosted runner alone' }
$told = [Collections.Generic.List[string]]::new()
function Say($text) { $told.Add("$text"); Write-Host $text }
$out = 'C:\signin'
$null = New-Item -ItemType Directory -Force $out
icacls $out /grant '*S-1-1-0:(OI)(CI)F' | Out-Null
$word = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ }) + 'a1!A'
$secret = ConvertTo-SecureString $word -AsPlainText -Force
Write-Host "::add-mask::$word"
$null = New-LocalUser 'signer' -Password $secret -AccountNeverExpires
Add-LocalGroupMember 'Remote Desktop Users' 'signer'
$who = [pscredential]::new("$env:COMPUTERNAME\signer", $secret)
@'
$once = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce'
$often = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$key = 'HKCU\Software\Microsoft\Windows\CurrentVersion\RunOnce'
foreach ($k in $once, $often) { if (-not (Test-Path $k)) { $null = New-Item $k -Force } }
Set-ItemProperty $often 'often' 'cmd /d /c reg query HKCU\Software\Microsoft\Windows\CurrentVersion\RunOnce > C:\signin\often.txt 2>&1'
Set-ItemProperty $once 'aplain' "cmd /d /c reg query $key /v aplain > C:\signin\plain.txt 2>&1"
Set-ItemProperty $once '!bkept' "cmd /d /c reg query $key /v !bkept > C:\signin\kept.txt 2>&1"
Set-ItemProperty $once '!cslow' 'cmd /d /c echo a> C:\signin\slow-begin.txt & ping -n 8 127.0.0.1 > nul & echo b> C:\signin\slow-end.txt'
foreach ($n in 255, 259, 260, 261, 300, 600) { $start = "cmd /d /c echo $n> C:\signin\length-$n.txt & rem "; Set-ItemProperty $once "d$n" ($start + ('x' * ($n - $start.Length))) }
'written' > C:\signin\written.txt
'@ | Set-Content C:\signin\write.ps1
$p = Start-Process powershell.exe -Credential $who -LoadUserProfile -WorkingDirectory C:\signin -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\signin\write.ps1' -PassThru
$p.WaitForExit(60000) | Out-Null
Say "values $(Test-Path C:\signin\written.txt)"
Set-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server' fDenyTSConnections 0
Set-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp' UserAuthentication 0
Set-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System' EnableFirstLogonAnimation 0 -ErrorAction SilentlyContinue
Start-Service TermService
Say "own session $([Diagnostics.Process]::GetCurrentProcess().SessionId) interactive $([Environment]::UserInteractive) port $((Test-NetConnection 127.0.0.1 -Port 3389 -WarningAction SilentlyContinue).TcpTestSucceeded) $((Get-CimInstance Win32_OperatingSystem).Caption)"
$null = New-Item 'HKCU:\Software\Microsoft\Terminal Server Client' -Force
Set-ItemProperty 'HKCU:\Software\Microsoft\Terminal Server Client' AuthenticationLevelOverride 0 -Type DWord
cmdkey /generic:TERMSRV/127.0.0.2 /user:"$env:COMPUTERNAME\signer" /pass:$word | Out-Null
$began = Get-Date
$client = Start-Process mstsc.exe -ArgumentList '/v:127.0.0.2', '/w:1024', '/h:768' -PassThru
$end = $began.AddSeconds(240)
while ((Get-Date) -lt $end -and -not (Test-Path C:\signin\slow-end.txt)) { Start-Sleep 2 }
Start-Sleep 15
Say "sessions: $((quser 2>&1 | Out-String) -replace '\s+', ' ')"
Say "client ended $($client.HasExited) window '$((Get-Process mstsc -ErrorAction SilentlyContinue).MainWindowTitle)'"
Get-ChildItem C:\signin -Filter *.txt | Sort-Object LastWriteTime | ForEach-Object { Say "$($_.LastWriteTime.ToString('HH:mm:ss.fff')) $($_.Name) = $(((Get-Content $_ -Raw) -replace '\s+', ' '))".Substring(0, [Math]::Min(700, "$($_.LastWriteTime.ToString('HH:mm:ss.fff')) $($_.Name) = $(((Get-Content $_ -Raw) -replace '\s+', ' '))".Length)) }
cmdkey /delete:TERMSRV/127.0.0.2 | Out-Null
for ($i = 0; $i -lt $told.Count; $i += 8) { $text = ($told[$i..([Math]::Min($i + 7, $told.Count - 1))] -join "`n") -replace '%', '%25' -replace "`r", '%0D' -replace "`n", '%0A'; Write-Host "::notice title=sign-in $($i / 8)::$text" }
