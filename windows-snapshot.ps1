param([int]$TargetPid)
$ErrorActionPreference = "Stop"
$p = Get-CimInstance Win32_PerfRawData_PerfProc_Process -Filter "IDProcess=$TargetPid"
$threads = @(Get-CimInstance Win32_PerfRawData_PerfProc_Thread -Filter "IDProcess=$TargetPid")
if (!$p -or $null -eq $p.WorkingSetPrivate -or !$threads.Count) { throw "Process counters unavailable for $TargetPid" }
$counts = @{}
foreach ($t in $threads) { $counts[$t.IDThread.ToString()] = [long]$t.ContextSwitchesPersec }
@{private_working_set_bytes=[long]$p.WorkingSetPrivate; switches=$counts; cpu_s=([double]$p.PercentProcessorTime / 1e7); ticks=[long]$p.Timestamp_PerfTime; frequency=[long]$p.Frequency_PerfTime} | ConvertTo-Json -Depth 3 -Compress
