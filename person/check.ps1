param([string]$Since)
$utf8 = New-Object System.Text.UTF8Encoding($false)
$in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf8)
$needles = @(); while ($null -ne ($line = $in.ReadLine())) { if ($line.Length -ge 4) { $needles += $line } }
$byte = [System.Text.Encoding]::GetEncoding(28591)
$forms = for ($i = 0; $i -lt $needles.Count; $i++) {
  $one = $needles[$i]
  foreach ($way in @(@('plain', $byte.GetString($utf8.GetBytes($one))), @('utf16', $byte.GetString([System.Text.Encoding]::Unicode.GetBytes($one))), @('url', [Uri]::EscapeDataString($one)), @('base64', [Convert]::ToBase64String($utf8.GetBytes($one))))) {
    [pscustomobject]@{ needle = $i + 1; way = $way[0]; text = $way[1] }
  }
}
$found = 0; $kept = 0; $files = 0
function Test-Text([string]$text, [string]$where) {
  foreach ($form in $forms) {
    if ($text.IndexOf($form.text, [StringComparison]::Ordinal) -lt 0) { continue }
    if ($form.needle -eq 1 -and $where -match '\\folder\\browser\\[0-9a-f]+\\profile\\Default\\(Login Data|Web Data|Sessions\\(?:Session|Tabs)_\d+)(-journal|-wal)?$') { $script:kept++; "KEPT BY CHROME the name in $($Matches[1])"; continue }
    $script:found++; "FOUND value $($form.needle) as $($form.way) in $where"
  }
}
foreach ($file in Get-ChildItem C:\run, $env:TEMP, C:\Windows\Temp -Recurse -File -Force -ErrorAction Ignore) {
  try {
    $stream = New-Object System.IO.FileStream($file.FullName, 'Open', 'Read', 'ReadWrite,Delete')
    $memory = New-Object System.IO.MemoryStream; $stream.CopyTo($memory); $stream.Dispose()
    $files++
    Test-Text ($byte.GetString($memory.ToArray())) $file.FullName
  } catch { "unread $($file.FullName)" }
}
$from = [datetime]::Parse($Since).ToUniversalTime()
$events = 0
foreach ($log in 'Security', 'Microsoft-Windows-PowerShell/Operational', 'Windows PowerShell', 'Application') {
  foreach ($event in Get-WinEvent -FilterHashtable @{ LogName = $log; StartTime = $from.ToLocalTime() } -ErrorAction Ignore) { $events++; Test-Text ($event.ToXml()) "the event log $log, event $($event.Id)" }
}
$history = "$env:APPDATA\Microsoft\Windows\PowerShell\PSReadLine\ConsoleHost_history.txt"
if (Test-Path $history) { Test-Text ([System.IO.File]::ReadAllText($history)) 'the history of PowerShell' }
"checked $($needles.Count) values, $files files, $events events, kept by Chrome $kept, found $found"
