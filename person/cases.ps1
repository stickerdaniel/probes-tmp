param([string]$Cases)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$ps = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$expected = @{
  'plain' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -eq 0 -and $r.form -eq 1 -and $r.submitted -eq 1 -and $r.right })
  'code-subject' = @('ready|typed the name and the password|asks for a code|took the code from its subject|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and $r.mail.right -and $r.mail.name -eq 1 -and $r.mail.secret -eq 1 -and $r.mail.opened.Count -eq 0 -and $r.mail.queries.Count -eq 1 })
  'code-body' = @('ready|typed the name and the password|asks for a code|took the code from the one opened mail|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and ($r.mail.opened -join ',') -eq 'm-3' })
  'code-wrong' = @('ready|typed the name and the password|asks for a code|took the code from the one opened mail|the browser folder of the mailbox is deleted|typed the code|kept a picture without inputs|stopped: the code was refused', { param($r) $r.code -ne 0 -and $r.codes -eq 1 })
  'mail-none' = @('ready|typed the name and the password|asks for a code|stopped: no mail came|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.opened.Count -eq 0 })
  'mail-zone' = @('ready|typed the name and the password|asks for a code|took the code from its subject|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and $r.mail.opened.Count -eq 0 })
  'mail-older' = @('ready|typed the name and the password|asks for a code|stopped: no mail came|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.opened.Count -eq 0 })
  'mail-check' = @('ready|typed the name and the password|asks for a code|stopped: the mailbox asks for something else than the password|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.secret -eq 0 })
  'mail-host' = @('ready|typed the name and the password|asks for a code|stopped: the mailbox asks for something else than the password|the browser folder of the mailbox is deleted|stopped: no code came', { param($r) $r.code -ne 0 -and $r.codes -eq 0 -and $r.mail.name -eq 1 -and $r.mail.secret -eq 0 })
  'mail-choice' = @('ready|typed the name and the password|asks for a code|took the code from the one opened mail|the browser folder of the mailbox is deleted|typed the code|the window closed by itself', { param($r) $r.code -eq 0 -and $r.codes -eq 1 -and $r.mail.right -and $r.mail.sent -eq 0 })
  'refused' = @('ready|typed the name and the password|kept a picture without inputs|stopped: the form came back', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'puzzle' = @('ready|typed the name and the password|kept a picture without inputs|stopped: the site asks for something else', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'phone' = @('ready|typed the name and the password|kept a picture without inputs|stopped: the site asks for something else', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'address' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'address-crash' = @('ready|typed the name and the password|the window closed by itself', { param($r) $r.code -ne 0 -and $r.submitted -eq 1 })
  'elsewhere' = @('ready|kept a picture without inputs|stopped: the sign-in form is not there', { param($r) $r.code -ne 0 -and $r.submitted -eq 0 })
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
foreach ($case in $Cases.Split(',')) {
  $variant, $fault = $case.Split('+')
  $letters = -join (1..12 | ForEach-Object { [char](Get-Random -InputObject (97..122)) })
  $user = "person.$letters@example.invalid"
  $password = "Tr0" + (-join (1..10 | ForEach-Object { [char](Get-Random -InputObject (65..90 + 97..122 + 48..57)) })) + '&=%"' + [char]0xE9 + ' ' + [char]0xDF + '!'
  Get-Process chrome -ErrorAction Ignore | Stop-Process -Force
  Remove-Item C:\run\unknown.png, C:\run\rehearsal.log, C:\run\stop, C:\run\folder, C:\run\files -Recurse -Force -ErrorAction Ignore
  $typist = 'typist.ps1'
  if ($fault -in 'unmasked', 'screen') {
    $text = [System.IO.File]::ReadAllText('C:\run\typist.ps1')
    $clear = '$brush.Clear([System.Drawing.Color]::Black)'; $fill = '$brush.FillRectangle([System.Drawing.Brushes]::Black, $place)'
    $release = '$brush.ReleaseHdc($canvas)'; $drawn = '$done = [Keys]::PrintWindow($handle, $canvas, 2)'
    foreach ($part in $clear, $fill, $release, $drawn) { if (($text.Length - $text.Replace($part, '').Length) -ne $part.Length) { "BROKEN $case"; $bad++ } }
    $bare = $text.Replace($clear, '$brush.DrawImage($print.image, [int]($print.left - $area.Left), [int]($print.top - $area.Top))')
    $bare = if ($fault -eq 'unmasked') { $bare.Replace($fill, '') } else { $bare.Replace($drawn, '$done = $true').Replace($release, $release + '; $brush.CopyFromScreen($edges.Left, $edges.Top, 0, 0, $print.Size)') }
    if ($bare -eq $text) { "BROKEN $case"; $bad++; continue }
    [System.IO.File]::WriteAllText('C:\run\typist-fault.ps1', $bare); $typist = 'typist-fault.ps1'
  } elseif ($fault) {
    $text = [System.IO.File]::ReadAllText('C:\run\typist.ps1').Replace("`r`n", "`n")
    $line = "  Say 'typed the name and the password'"
    $planted = @{ said = "  Say `"typed `$secret`""; file = "  [System.IO.File]::WriteAllText('C:\run\files\note.txt', `$secret)`n$line"; argument = "  Start-Process cmd.exe -ArgumentList '/c', `"rem `$secret`" -WindowStyle Hidden`n$line" }[$fault]
    $text = $text.Replace("  `$password = `$null`n", "  `$secret = `$password`n").Replace($line, $planted)
    if (-not $text.Contains('$secret = $password') -or -not $text.Contains($planted)) { "BROKEN $case"; $bad++; continue }
    [System.IO.File]::WriteAllText('C:\run\typist-fault.ps1', $text); $typist = 'typist-fault.ps1'
  }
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
  Remove-Item C:\run\typist-fault.ps1 -ErrorAction Ignore
  $log = [System.IO.File]::ReadAllText('C:\run\rehearsal.log')
  $check = Start-Quiet $ps "-NoProfile -ExecutionPolicy Bypass -File C:\run\check.ps1 -Since $since"
  Tell $check @($user, $password); $check.StandardInput.Close()
  $report = @($check.StandardOutput.ReadToEnd().Trim().Split("`n") | ForEach-Object { $_.Trim() })
  $heard = ($words -join '|')
  $here = $heard.Contains($password) -or $heard.Contains($user) -or $log.Contains($password) -or $log.Contains($user) -or "$heard$log".Contains($password.Substring(0, 13))
  $found = $here -or -not ($report[-1] -like '*found 0')
  $result = if ($log -match 'RESULT (\{.*\})') { $Matches[1] | ConvertFrom-Json }
  $red = 0; $blue = 0; $black = 0; $bubble = 0
  if (Test-Path C:\run\unknown.png) {
    $image = [System.Drawing.Bitmap]::FromFile('C:\run\unknown.png')
    for ($x = 0; $x -lt $image.Width; $x += 2) { for ($y = 0; $y -lt $image.Height; $y += 2) { $c = $image.GetPixel($x, $y); if ($c.R -eq 11 -and $c.G -eq 87 -and $c.B -eq 208) { $bubble++ } elseif ($c.R -eq 255 -and $c.G -eq 0 -and $c.B -eq 0) { $red++ } elseif ($c.B -gt 180 -and $c.R -lt 90 -and $c.G -lt 90) { $blue++ } elseif ($c.R + $c.G + $c.B -eq 0) { $black++ } } }
    $image.Dispose()
    "PICTURE $case red $red blue $blue black $black bubble $bubble"
    "IMAGE $case"; [Convert]::ToBase64String([System.IO.File]::ReadAllBytes('C:\run\unknown.png')); 'IMAGEEND'
  }
  if ($fault -in 'unmasked', 'screen') {
    $right = if ($fault -eq 'screen') { $bubble -gt 100 } else { $red -gt 500 }
    "PROOF $case $(if ($right) { 'found' } else { 'MISSED' }): $red red points, $bubble points of the window over the page"
  } elseif ($fault) {
    $right = $found
    "PROOF $case $(if ($right) { 'found' } else { 'MISSED' }): $(if ($here) { 'in what was said' } else { ($report | Where-Object { $_ -like 'FOUND*' } | Select-Object -First 2) -join '; ' })"
  } else {
    $right = -not $found -and ($variant -ne 'plan' -or $report[-1] -like '*kept by Chrome 0*') -and $heard -eq $expected[$variant][0] -and $result -and (& $expected[$variant][1] $result)
    if ($variant -in 'puzzle', 'phone') { $right = $right -and $red -eq 0 -and $bubble -eq 0 -and $blue -gt 100 -and $black -gt 1000 }
    "CASE $case $(if ($right) { 'right' } else { 'WRONG' }) | $($report[-1])"
    $report | Where-Object { $_ -like 'FOUND*' -or $_ -like 'KEPT*' } | Select-Object -First 8
    if (-not $right) { "heard: $(if ($here) { 'hidden' } else { $heard })"; "expected: $($expected[$variant][0])" }
    if (-not $here) { $log.Split("`n") | Where-Object { $_ -match '^(FIRST|AGAIN|RESULT|The sign-in|Stopped|All|read|  reply)' } }
  }
  if (-not $right) {
    $bad++
    if ($fault) { "heard: $(if ($here) { 'hidden' } else { $heard })" }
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
