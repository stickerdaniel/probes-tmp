param([string]$file)
Add-Type -Namespace Sys -Name Info -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct Memory { public uint Length; public uint Load; public ulong Total; public ulong Free; public ulong Limit; public ulong Left; public ulong V; public ulong VF; public ulong E; }
[DllImport("kernel32.dll")] public static extern bool GlobalMemoryStatusEx(ref Memory m);
[DllImport("kernel32.dll")] public static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
'@
$gb = 1GB
$job = $null; $asked = $null; $before = $null
while ($true) {
  $round = Get-Date
  $m = New-Object Sys.Info+Memory; $m.Length = [Runtime.InteropServices.Marshal]::SizeOf($m); $null = [Sys.Info]::GlobalMemoryStatusEx([ref]$m)
  $i = 0L; $k = 0L; $u = 0L; $null = [Sys.Info]::GetSystemTimes([ref]$i, [ref]$k, [ref]$u)
  $cpu = if ($before) { $all = ($k + $u) - ($before[1] + $before[2]); if ($all -gt 0) { [Math]::Round(100 * (1 - ($i - $before[0]) / $all)) } else { 0 } } else { '-' }
  $before = $i, $k, $u
  $all = [Diagnostics.Process]::GetProcesses()
  $top = ($all | Sort-Object PrivateMemorySize64 -Descending | Select-Object -First 5 | ForEach-Object { "$($_.ProcessName) $([Math]::Round($_.PrivateMemorySize64 / 1MB))" }) -join ', '
  $counts = ('ownmcp-desktop', 'ownmcp-engine', 'ownmcp-stdio', 'msedgewebview2', 'powershell', 'WmiPrvSE' | ForEach-Object { $name = $_; "$name $(@($all | Where-Object ProcessName -like "$name*").Count)" }) -join ', '
  $disk = [Math]::Round(([IO.DriveInfo]'C').AvailableFreeSpace / $gb, 1)
  if (-not $job) { $asked = Get-Date; $job = Start-ThreadJob { $w = [Diagnostics.Stopwatch]::StartNew(); $null = Get-CimInstance Win32_Process -Filter "Name LIKE 'ownmcp%'"; $w.ElapsedMilliseconds } }
  if (Wait-Job $job -Timeout 5) { $wmi = "$(Receive-Job $job 2>&1) ms"; Remove-Job $job -Force; $job = $null } else { $wmi = "NO ANSWER for $([Math]::Round(((Get-Date) - $asked).TotalSeconds)) s" }
  $line = '{0:HH:mm:ss}Z free {1:n1} of {2:n1} GB, commit {3:n1} of {4:n1} GB, cpu {5} %, C: {6} GB, {7} processes, wmi {8} | {9} | {10}' -f $round.ToUniversalTime(), ($m.Free / $gb), ($m.Total / $gb), (($m.Limit - $m.Left) / $gb), ($m.Limit / $gb), $cpu, $disk, $all.Count, $wmi, $counts, $top
  [IO.File]::AppendAllText($file, "$line`n")
  $rest = 10 - ((Get-Date) - $round).TotalSeconds
  if ($rest -gt 0) { Start-Sleep -Milliseconds (1000 * $rest) }
}
