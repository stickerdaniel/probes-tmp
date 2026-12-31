$ending = @{}
$events = Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4688, 4689 } -Oldest
foreach ($event in $events) {
  $data = @{}
  foreach ($item in ([xml]$event.ToXml()).Event.EventData.Data) { $data[$item.Name] = $item.'#text' }
  $at = $event.TimeCreated.ToUniversalTime().ToString('HH:mm:ss.fff')
  if ($event.Id -eq 4688) {
    if ("$($data.NewProcessName) $($data.CommandLine)" -notmatch 'ownmcp') { continue }
    $who = [Convert]::ToInt64($data.NewProcessId, 16); $by = [Convert]::ToInt64($data.ProcessId, 16)
    if ($data.CommandLine -match 'end-programs') { $ending[$data.NewProcessId] = $true } else { $ending.Remove($data.NewProcessId) }
    "PROCESS $at start $who by $by $(Split-Path -Leaf $data.ParentProcessName) | $($data.CommandLine)"
  } elseif ($data.ProcessName -match 'ownmcp|Au_' -or $ending[$data.ProcessId]) {
    "PROCESS $at end $([Convert]::ToInt64($data.ProcessId, 16)) $(Split-Path -Leaf $data.ProcessName) status $($data.Status)"
  }
}
