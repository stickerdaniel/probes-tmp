param($setups)
$ErrorActionPreference = 'Continue'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'hosted runner alone' }
$told = [Collections.Generic.List[string]]::new()
function Say($text) { $told.Add("$text"); Write-Host $text }
Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
$out = 'C:\signin'
$null = New-Item -ItemType Directory -Force $out, "$out\tmp"
icacls $out /grant '*S-1-1-0:(OI)(CI)F' | Out-Null
Copy-Item "$setups\draft-1.exe", "$setups\draft-2.exe" $out
[Environment]::SetEnvironmentVariable('HELD_LOG', "$out\held.log", 'Machine')
$word = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ }) + 'a1!A'
Write-Host "::add-mask::$word"
$secret = ConvertTo-SecureString $word -AsPlainText -Force
$null = New-LocalUser 'signer' -Password $secret -AccountNeverExpires
Add-LocalGroupMember 'Remote Desktop Users' 'signer'
$who = [pscredential]::new("$env:COMPUTERNAME\signer", $secret)
@'
param($what)
$env:TEMP = 'C:\signin\tmp'; $env:TMP = $env:TEMP
$env:USERPROFILE = 'C:\Users\signer'; $env:LOCALAPPDATA = 'C:\Users\signer\AppData\Local'; $env:APPDATA = 'C:\Users\signer\AppData\Roaming'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if ($what -eq 'old') {
  Start-Process C:\signin\draft-1.exe '/S /D=C:\Users\signer\AppData\Local\OwnMCP' -Wait
  if (-not (Test-Path $run)) { $null = New-Item $run -Force }
  Set-ItemProperty $run 'OwnMCP' "`"C:\Users\signer\AppData\Local\OwnMCP\ownmcp-desktop.exe`" --background"
}
if ($what -eq 'new') { Start-Process C:\signin\draft-2.exe '/S /UPDATE /R /ARGS --background' -Wait }
if ($what -eq 'arm') { Set-ItemProperty $run 'OwnMCP ownmcp-put-back-1.cmd' (Get-Content C:\signin\armed.txt -Raw).Trim() }
if ($what -eq 'who') { "$(whoami) | known '$([Environment]::GetFolderPath('LocalApplicationData'))' | there $(Test-Path $env:LOCALAPPDATA) | $((Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders').'Local AppData')" | Set-Content C:\signin\who.txt }
if (-not (Test-Path $run)) { $null = New-Item $run -Force }
$key = Get-Item $run
$key.GetValueNames() | ForEach-Object { "$_ = $($key.GetValue($_))" } | Set-Content "C:\signin\run-$what.txt"
'@ | Set-Content "$out\as-signer.ps1"
function As($what, [switch]$NoWait) {
  $p = Start-Process powershell.exe -Credential $who -LoadUserProfile -WorkingDirectory $out -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "$out\as-signer.ps1", $what -PassThru
  if (-not $NoWait) { $null = $p.WaitForExit(90000) }
}
$names = 'ownmcp-sqlcipher.node', 'ownmcp-icu.dll', 'icudt79l.dat', 'ownmcp.exe', 'ownmcp-stdio.exe', 'ownmcp-engine.exe', 'ownmcp-desktop.exe'
$root = 'C:\Users\signer\AppData\Local\OwnMCP'
function Files { ($names | ForEach-Object { try { [regex]::Match([Text.Encoding]::Latin1.GetString([IO.File]::ReadAllBytes("$root\$_")), 'HELDVERSION-(\d)').Groups[1].Value } catch { '-' } }) -join '' }
function Olds { @(Get-ChildItem $root -Filter *.old -ErrorAction SilentlyContinue).Count }
function Answer { try { $c = [Net.Sockets.TcpClient]::new('127.0.0.1', 47321); $c.ReceiveTimeout = 3000; $r = [IO.StreamReader]::new($c.GetStream()); $l = $r.ReadLine(); $c.Dispose(); $l } catch { 'nobody' } }
Set-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server' fDenyTSConnections 0
Set-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp' UserAuthentication 0
Set-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System' EnableFirstLogonAnimation 0 -ErrorAction SilentlyContinue
Start-Service TermService
$null = New-Item 'HKCU:\Software\Microsoft\Terminal Server Client' -Force
Set-ItemProperty 'HKCU:\Software\Microsoft\Terminal Server Client' AuthenticationLevelOverride 0 -Type DWord
cmdkey /generic:TERMSRV/127.0.0.2 /user:"$env:COMPUTERNAME\signer" /pass:$word | Out-Null
$steps = @(
  @{ at = 'after three old files'; hold = "$root\ownmcp.exe"; reached = { (Olds) -eq 3 }; wanted = 'v1' },
  @{ at = 'before the new app'; hold = "$root\ownmcp-new\ownmcp-desktop.exe"; reached = { (Olds) -eq 7 -and (Test-Path "$root\ownmcp-engine.exe") }; wanted = 'v1' },
  @{ at = 'after the last'; hold = "$root\ownmcp-put-back-1.cmd"; reached = { (Olds) -eq 7 -and (Test-Path "$root\ownmcp-desktop.exe") }; wanted = 'v2'; arm = $true }
)
As 'who'
Say "WHO $(Get-Content "$out\who.txt" -ErrorAction SilentlyContinue) | profiles $((Get-ChildItem C:\Users).Name -join ',')"
foreach ($step in $steps) {
  Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
  As 'old'
  $first = Files
  Remove-Item "$out\held.log" -ErrorAction SilentlyContinue
  $holder = Start-Process powershell.exe -ArgumentList '-NoProfile', '-Command', "`$f = `$null; while (`$f -eq `$null) { try { `$f = [IO.File]::Open('$($step.hold)', 'Open', 'Read', 'ReadWrite') } catch {} }; Start-Sleep 120" -PassThru
  Start-Sleep 2
  As 'new' -NoWait
  $end = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $end -and -not (& $step.reached)) { Start-Sleep -Milliseconds 50 }
  $isReached = & $step.reached
  Get-Process draft-2 -ErrorAction SilentlyContinue | Stop-Process -Force
  Stop-Process $holder -Force
  Start-Sleep 2
  $between = Files
  if ($step.arm) { As 'arm' } else { As 'look'; (Get-Content "$out\run-look.txt" | Where-Object { $_ -like 'OwnMCP ownmcp-put-back*' }) -replace '^OwnMCP ownmcp-put-back-1.cmd = ', '' | Set-Content "$out\armed.txt" }
  $ran = Get-Content "$out\run-$(if ($step.arm) { 'arm' } else { 'look' }).txt"
  $client = Start-Process mstsc.exe -ArgumentList '/v:127.0.0.2', '/w:1024', '/h:768' -PassThru
  $end = (Get-Date).AddSeconds(120)
  while ((Get-Date) -lt $end -and (Answer) -eq 'nobody') { Start-Sleep 1 }
  Start-Sleep 8
  $got = Answer
  $session = [regex]::Match((quser 2>&1 | Out-String), 'signer\s+\S*\s+(\d+)\s+Active').Groups[1].Value
  As 'look'
  $left = @(Get-Content "$out\run-look.txt")
  $rest = (Get-ChildItem $root -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'old$|cmd$|^ownmcp-new$' }).Name -join ','
  $after = Files
  $isGood = $isReached -and $got -eq $step.wanted -and $after -eq ($step.wanted.Substring(1) * 7) -and $rest -eq '' -and $left.Count -eq 1
  Say "SIGNIN $($step.at) | $(if ($isGood) { 'GOOD' } else { 'WRONG' }) reached $isReached session '$session' first $first between $between after $after answers $got rest '$rest' entries before $($ran.Count) after $($left.Count)"
  Say "  entries: $($ran -join ' ;; ')"
  Say "  log: $((Get-Content "$out\held.log" -ErrorAction SilentlyContinue | ForEach-Object { $_ -replace '^\d+ ', '' }) -join ' ;; ')"
  if ($session) { logoff $session }
  Stop-Process $client -Force -ErrorAction SilentlyContinue
  Start-Sleep 6
}
cmdkey /delete:TERMSRV/127.0.0.2 | Out-Null
Write-Host "::notice title=real sign-in::$(($told -join "`n") -replace '%', '%25' -replace "`r", '%0D' -replace "`n", '%0A')"
