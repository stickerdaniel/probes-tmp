param([int]$TargetPid)
$ErrorActionPreference = 'Stop'
$paths = '\Thread(*)\ID Process','\Thread(*)\ID Thread','\Thread(*)\Context Switches/sec','\Process(*)\ID Process','\Process(*)\Working Set - Private'
$packet = Get-Counter -Counter $paths -ErrorAction SilentlyContinue
if (!$packet) {throw 'Get-Counter returned no sample set'}
$samples = @($packet.CounterSamples | Select-Object Path,RawValue)
$pidCpu = (Get-Process -Id $TargetPid).TotalProcessorTime.TotalSeconds
@{samples=$samples;cpu_s=$pidCpu;ticks=[long]$packet.Timestamp.ToUniversalTime().Ticks;frequency=10000000} | ConvertTo-Json -Depth 3 -Compress
