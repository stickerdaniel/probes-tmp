param([string]$round, [string]$without, [string]$with)
$ErrorActionPreference = 'Stop'
$folder = "$env:LOCALAPPDATA\OwnMCP"
Add-Type -Namespace Nt -Name Hold -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h); [DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr h);'
[Diagnostics.Process]::EnterDebugMode()
$clock = [Diagnostics.Stopwatch]::StartNew()
function Say($text) { "{0,7:n1} s  {1}" -f $clock.Elapsed.TotalSeconds, $text }
function Ours { (Get-Process ownmcp* -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $(Split-Path $_.Path -Leaf) $($_.MainModule.FileVersionInfo.FileVersion)" }) -join '; ' }
function Version { (Get-Item "$folder\ownmcp-desktop.exe" -ErrorAction SilentlyContinue).VersionInfo.FileVersion }
function Start-Old {
  Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force
  $setup = Start-Process "$round\OwnMCP_0.1.0_x64-setup.exe" -ArgumentList '/S' -PassThru
  $null = $setup.Handle; $setup.WaitForExit()
  Start-Process "$folder\ownmcp-desktop.exe" | Out-Null
  $end = (Get-Date).AddSeconds(60)
  while (-not (Get-Process ownmcp-engine -ErrorAction SilentlyContinue) -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
  Start-Sleep 5
  Say "0.1.0 set up with code $($setup.ExitCode), files $(Version), runs: $(Ours)"
}
function Watch($setup, $limit) {
  $null = $setup.Handle
  $began = $clock.Elapsed.TotalSeconds
  $scripts = @{}
  $opened = $null
  while (-not $setup.HasExited -and $clock.Elapsed.TotalSeconds - $began -lt $limit) {
    foreach ($one in Get-Process powershell -ErrorAction SilentlyContinue) { if (-not $scripts[$one.Id]) { $null = $one.Handle; $scripts[$one.Id] = $one; Say "a PowerShell starts: $($one.Id)" } }
    Start-Sleep -Milliseconds 50
  }
  Say "setup ended: $($setup.HasExited), code $(if ($setup.HasExited) { $setup.ExitCode }), after $([Math]::Round($clock.Elapsed.TotalSeconds - $began, 1)) s"
  foreach ($one in $scripts.Values) { if ($one.HasExited) { Say "PowerShell $($one.Id) ran $([Math]::Round(($one.ExitTime - $one.StartTime).TotalSeconds, 2)) s, code $($one.ExitCode)" } else { Say "PowerShell $($one.Id) still runs" } }
  Say "files $(Version), runs: $(Ours)"
}
function Hold-Wmi {
  $service = Get-CimInstance Win32_Service -Filter "Name='winmgmt'"
  $beside = @(Get-CimInstance Win32_Service -Filter "ProcessId=$($service.ProcessId)").Name -join ', '
  $script:host1 = [Diagnostics.Process]::GetProcessById($service.ProcessId)
  $code = [Nt.Hold]::NtSuspendProcess($script:host1.Handle)
  Say "WMI held: process $($service.ProcessId) with $beside, code $code"
}
function Free-Wmi { Say "WMI goes on, code $([Nt.Hold]::NtResumeProcess($script:host1.Handle))" }
function Later { Start-Sleep 15; Say "15 s later, runs: $(Ours)"; Say "files: $((Get-ChildItem $folder -ErrorAction SilentlyContinue | ForEach-Object Name) -join ', ')" }
$update = '/S', '/UPDATE', '/R', '/ARGS'
function Case-without { Start-Old; Hold-Wmi; try { $setup = Start-Process $without -ArgumentList $update -PassThru; Watch $setup 330 } finally { Free-Wmi }; Watch $setup 120; Later }
function Case-with { Start-Old; Hold-Wmi; try { $setup = Start-Process $with -ArgumentList $update -PassThru; Watch $setup 200; Later } finally { Free-Wmi } }
function Case-normal { foreach ($time in 1..4) { Start-Old; $setup = Start-Process $with -ArgumentList $update -PassThru; Watch $setup 200 }; Later }
function Case-stays {
  Start-Old; Hold-Wmi
  try {
    $held = [IO.File]::Open("$folder\ownmcp-desktop.exe", 'Open', 'Read', 'ReadWrite,Delete,Inheritable')
    $setup = Start-Process $with -ArgumentList $update -PassThru -NoNewWindow
    $held.Dispose()
    Watch $setup 200; Later
  } finally { Free-Wmi }
}
function Case-uninstall {
  Start-Old; Hold-Wmi
  try {
    $setup = Start-Process $with -ArgumentList '/S' -PassThru; Watch $setup 200
    Start-Process "$folder\ownmcp-desktop.exe" | Out-Null; Start-Sleep 10; Say "runs: $(Ours)"
    $setup = Start-Process "$folder\uninstall.exe" -ArgumentList '/S', "_?=$folder" -PassThru; Watch $setup 200; Later
    Say "entry: $((Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OwnMCP -ErrorAction SilentlyContinue).DisplayVersion)"
  } finally { Free-Wmi }
}
foreach ($case in $args) { "=== $case"; & "Case-$case" }
