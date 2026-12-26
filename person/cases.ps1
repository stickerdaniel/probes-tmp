param([string]$Cases)
$ErrorActionPreference = 'Stop'
$dots = [char]0x2026
$unknown = "unknown page [a-z0-9.:]+((?:/(?:login|checkpoint|challenge|uas|feed|in|$dots))*), fields \d+, buttons \d+, links \d+, images \d+, words ((?:none|code|phone|identity|puzzle|locked| )+)"
$ps = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$expected = @{
  'plain' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -eq 0 -and $r.form -eq 1 -and $r.submitted -eq 1 -and $r.right })
  'code-subject' = @('ready|typed the name and the password|asks for a code|took the code from its subject|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and $r.mail.right -and $r.mail.name -eq 1 -and $r.mail.secret -eq 1 -and $r.mail.opened.Count -eq 0 -and $r.mail.queries.Count -eq 1 })
  'code-body' = @('ready|typed the name and the password|asks for a code|took the code from the one opened mail|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and ($r.mail.opened -join ',') -eq 'm-3' })
  'code-wrong' = @('ready|typed the name and the password|asks for a code|took the code from the one opened mail|the browser folder of the mailbox is deleted|typed the code|UNKNOWN|stopped: the code was refused', { param($r) $r.code -ne 0 -and $r.codes -eq 1 })
  'mail-none' = @('ready|typed the name and the password|asks for a code|stopped: no mail came|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.opened.Count -eq 0 })
  'mail-zone' = @('ready|typed the name and the password|asks for a code|took the code from its subject|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and $r.mail.opened.Count -eq 0 })
  'mail-older' = @('ready|typed the name and the password|asks for a code|stopped: no mail came|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.opened.Count -eq 0 })
  'mail-check' = @('ready|typed the name and the password|asks for a code|stopped: the mailbox asks for something else than the password|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.secret -eq 0 })
  'mail-host' = @('ready|typed the name and the password|asks for a code|stopped: the mailbox asks for something else than the password|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.name -eq 1 -and $r.mail.secret -eq 0 })
  'mail-choice' = @('ready|typed the name and the password|asks for a code|took the code from the one opened mail|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and $r.mail.right -and $r.mail.sent -eq 0 })
  'refused' = @('ready|typed the name and the password|UNKNOWN|stopped: the form came back', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'puzzle' = @('ready|typed the name and the password|UNKNOWN|stopped: the site asks for something else', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'phone' = @('ready|typed the name and the password|UNKNOWN|stopped: the site asks for something else', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'address' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'address-crash' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'elsewhere' = @('ready|UNKNOWN|stopped: the sign-in form is not there', { param($r) $r.code -ne 0 -and $r.submitted -eq 0 })
  'plan' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -eq 0 -and $r.second -eq 0 -and $r.forgotten -eq 0 -and -not $r.folder })
}
function Start-Quiet([string]$program, [string]$arguments, [string]$at = 'C:\run') {
  $info = New-Object System.Diagnostics.ProcessStartInfo($program, $arguments)
  $info.UseShellExecute = $false; $info.WorkingDirectory = $at; $info.CreateNoWindow = $true
  $info.RedirectStandardInput = $true; $info.RedirectStandardOutput = $true
  $info.StandardOutputEncoding = $utf8
  [System.Diagnostics.Process]::Start($info)
}
function Tell($process, [string[]]$lines) { foreach ($line in $lines) { $bytes = $utf8.GetBytes("$line`n"); $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length) }; $process.StandardInput.BaseStream.Flush() }
function Hash([string]$text) { -join ([System.Security.Cryptography.SHA256]::Create().ComputeHash($utf8.GetBytes($text)) | ForEach-Object { $_.ToString('x2') }) }
$bad = 0
$named = @{ 'puzzle' = @("/checkpoint/challenge/$dots", 'puzzle'); 'phone' = @("/checkpoint/challenge/$dots", 'phone'); 'page-id' = @("/checkpoint/challenge/$dots", 'none'); 'page-name' = @("/in/$dots", 'none') }
foreach ($one in 1..25) { $expected["page-$one"] = $expected['puzzle'] }
foreach ($one in 'page-id', 'page-name') { $expected[$one] = $expected['puzzle'] }
function Files { @(Get-ChildItem C:\run -File | Where-Object { $_.Name -ne 'rehearsal.log' } | ForEach-Object { "$($_.Name) $($_.Length)" }) -join '|' }
foreach ($case in $Cases.Split(',')) {
  $variant, $fault = $case.Split('+')
  $letters = -join (1..12 | ForEach-Object { [char](Get-Random -InputObject (97..122)) })
  $user = "person.$letters@example.invalid"
  $password = "Tr0" + (-join (1..10 | ForEach-Object { [char](Get-Random -InputObject (65..90 + 97..122 + 48..57)) })) + '&=%"' + [char]0xE9 + ' ' + [char]0xDF + '!'
  Get-Process chrome -ErrorAction Ignore | Stop-Process -Force
  Remove-Item C:\run\rehearsal.log, C:\run\stop, C:\run\folder, C:\run\files -Recurse -Force -ErrorAction Ignore
  $typist = 'typist.ps1'
  if ($fault -eq 'path') {
    $text = [System.IO.File]::ReadAllText('C:\run\typist.ps1'); $raw = $text.Replace('if ($_ -cin $known) { $_ } else { [char]0x2026 }', '$_')
    if ($raw -eq $text) { "BROKEN $case"; $bad++; continue }
    [System.IO.File]::WriteAllText('C:\run\typist-fault.ps1', $raw); $typist = 'typist-fault.ps1'
  } elseif ($fault -eq 'temp') {
    $text = [System.IO.File]::ReadAllText('C:\run\typist.ps1'); $raw = $text.Replace('  $signs = @(', '  [System.IO.File]::WriteAllText("$env:TEMP\page.txt", $text); $signs = @(')
    if ($raw -eq $text) { "BROKEN $case"; $bad++; continue }
    [System.IO.File]::WriteAllText('C:\run\typist-fault.ps1', $raw); $typist = 'typist-fault.ps1'
  } elseif ($fault) {
    $text = [System.IO.File]::ReadAllText('C:\run\typist.ps1').Replace("`r`n", "`n")
    $line = "  Say 'typed the name and the password'"
    $planted = @{ said = "  Say `"typed `$secret`""; file = "  [System.IO.File]::WriteAllText('C:\run\files\note.txt', `$secret)`n$line"; argument = "  Start-Process cmd.exe -ArgumentList '/c', `"rem `$secret`" -WindowStyle Hidden`n$line" }[$fault]
    $text = $text.Replace("  `$password = `$null`n", "  `$secret = `$password`n").Replace($line, $planted)
    if (-not $text.Contains('$secret = $password') -or -not $text.Contains($planted)) { "BROKEN $case"; $bad++; continue }
    [System.IO.File]::WriteAllText('C:\run\typist-fault.ps1', $text); $typist = 'typist-fault.ps1'
  }
  $before = Files
  $since = (Get-Date).ToUniversalTime().ToString('o')
  $stage = Start-Quiet 'C:\ownmcp\bun.exe' "apps\engine\test\rehearsal.ts $variant $(Hash $user) $(Hash $password)" 'C:\ownmcp\repo'
  $hands = Start-Quiet $ps "-NoProfile -ExecutionPolicy Bypass -File C:\run\$typist -Rules C:\run\rules-test.json"
  $relay = Start-Quiet $ps '-NoProfile -ExecutionPolicy Bypass -File C:\run\relay.ps1 -Start C:\run\mailbox.cmd'
  Tell $relay @($user, $password)
  $words = @()
  while ($null -ne ($line = $relay.StandardOutput.ReadLine())) {
    $words += $line
    if ($line -eq 'asks for a code') { Tell $relay @($user, $password) }
    if ($line -like 'stopped:*') { Set-Content C:\run\stop 1 }
  }
  if (-not $stage.WaitForExit(900000)) { $stage.Kill() }
  Remove-Item C:\run\stop -ErrorAction Ignore
  $after = Files
  Remove-Item C:\run\typist-fault.ps1 -ErrorAction Ignore
  $log = [System.IO.File]::ReadAllText('C:\run\rehearsal.log')
  $check = Start-Quiet $ps "-NoProfile -ExecutionPolicy Bypass -File C:\run\check.ps1 -Since $since"
  Tell $check @($user, $password, $letters); $check.StandardInput.Close()
  $report = @($check.StandardOutput.ReadToEnd().Trim().Split("`n") | ForEach-Object { $_.Trim() })
  Remove-Item "$env:TEMP\page.txt" -ErrorAction Ignore
  $heard = ($words -join '|')
  $here = $heard.Contains($password) -or $heard.Contains($user) -or $log.Contains($password) -or $log.Contains($user) -or "$heard$log".Contains($password.Substring(0, 13))
  $found = $here -or -not ($report[-1] -like '*found 0')
  $result = if ($log -match 'RESULT (\{.*\})') { $Matches[1] | ConvertFrom-Json }
  $own = @($letters, '482915', '912', 'secretword', 'AgGx') | Where-Object { $heard.IndexOf($_, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
  $line = @($words | Where-Object { $_ -like 'unknown page*' })[0]
  $closed = [regex]::Replace($heard, "(?<=\|)$unknown(?=\|)", 'UNKNOWN')
  if ($line -and -not $here -and -not $own) { "SAID $case | $line" }
  if ($fault -eq 'path') {
    $right = @($own).Count -gt 0 -and $closed -ne $expected[$variant][0]
    "PROOF $case $(if ($right) { 'found' } else { 'MISSED' }): $(@($own).Count) values of the person in what was said"
  } elseif ($fault) {
    $right = $found
    "PROOF $case $(if ($right) { 'found' } else { 'MISSED' }): $(if ($here) { 'in what was said' } else { ($report | Where-Object { $_ -like 'FOUND*' } | Select-Object -First 2) -join '; ' })"
  } else {
    $right = -not $found -and ($variant -ne 'plan' -or $report[-1] -like '*kept by Chrome 0*') -and $closed -eq $expected[$variant][0] -and -not $own -and $before -eq $after -and $result -and (& $expected[$variant][1] $result)
    if ($named[$variant]) { $right = $right -and $line -match "^$unknown$" -and $Matches[1] -eq $named[$variant][0] -and $Matches[2] -eq $named[$variant][1] }
    "CASE $case $(if ($right) { 'right' } else { 'WRONG' }) | $($report[-1])"
    $report | Where-Object { $_ -like 'FOUND*' -or $_ -like 'KEPT*' } | Select-Object -First 8
    if ($before -ne $after) { "files before: $before"; "files after: $after" }
    if (-not $right) { "heard: $(if ($here -or $own) { 'hidden' } else { $heard })"; "expected: $($expected[$variant][0])" }
    if (-not $here) { $log.Split("`n") | Where-Object { $_ -match '^(FIRST|AGAIN|RESULT|The sign-in|Stopped|All|read|  reply)' } }
  }
  if (-not $right) {
    $bad++
    if ($fault) { "heard: $(if ($here -or $own) { 'hidden' } else { $heard })" }
    $from = [datetime]::Parse($since).ToLocalTime()
    Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4688; StartTime = $from } -ErrorAction Ignore | Sort-Object TimeCreated | ForEach-Object {
      $data = ([xml]$_.ToXml()).Event.EventData.Data
      $new = Split-Path -Leaf (@($data | Where-Object { $_.Name -eq 'NewProcessName' })[0].'#text')
      $parent = Split-Path -Leaf (@($data | Where-Object { $_.Name -eq 'ParentProcessName' })[0].'#text')
      if ($new -ne 'chrome.exe') { "started: $([int]($_.TimeCreated - $from).TotalSeconds)s $new by $parent" }
    } | Select-Object -First 80
  }
}
"wrong cases $bad"
exit $bad
