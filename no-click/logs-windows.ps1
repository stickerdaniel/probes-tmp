param([string]$start)
$since = [datetime]::Parse($start, [cultureinfo]::InvariantCulture, 'RoundtripKind').ToLocalTime()
eventcreate.exe /T INFORMATION /ID 100 /L APPLICATION /SO ownmcp-probe /D 'ownmcp-probe-marker' | Out-Null
Start-Sleep 2
$read = 0; $logs = 0; $found = @{}
$words = 'ownmcp-probe-marker', 'ownmcp-no-program', '127.0.0.1', 'example.invalid'
foreach ($word in $words) { $found[$word] = @() }
foreach ($log in Get-WinEvent -ListLog * -ErrorAction SilentlyContinue | Where-Object { $_.RecordCount -gt 0 -and $_.LastWriteTime -ge $since.AddMinutes(-1) }) {
  $logs++
  foreach ($event in Get-WinEvent -FilterHashtable @{ LogName = $log.LogName; StartTime = $since } -ErrorAction SilentlyContinue) {
    $read++
    $xml = $event.ToXml()
    foreach ($word in $words) { if ($xml.IndexOf($word, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $found[$word] += "$($log.LogName) $($event.Id) $($event.TimeCreated.ToString('HH:mm:ss')) $xml" } }
  }
}
Write-Host "SYSTEM LOG Windows since ${start}: $read events in $logs logs read, control line found $($found['ownmcp-probe-marker'].Count) times"
foreach ($word in $words[1..3]) {
  Write-Host "SYSTEM LOG Windows ${word}: $($found[$word].Count) lines"
  $found[$word] | Select-Object -First 8 | ForEach-Object { Write-Host "SYSTEM LOG LINE $($_.Substring(0, [Math]::Min(700, $_.Length)))" }
}
