param([string]$without, [string]$with)
$ErrorActionPreference = 'Stop'
Add-Type -Path "$PSScriptRoot\disk.cs"
$user = "$env:USERPROFILE\NTUSER.DAT"; $classes = "$env:LOCALAPPDATA\Microsoft\Windows\UsrClass.dat"
$HKCU = [IntPtr]::new(-2147483647)
function Say($t) { Write-Host "$((Get-Date).ToUniversalTime().ToString('HH:mm:ss.fff'))Z $t" }
function FlushBoth { $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Classes', $true); $c = [Disk]::RegFlushKey($k.Handle.DangerousGetHandle()); $u = [Disk]::RegFlushKey($HKCU); Say "flush classes $c, user $u" }
function Marks($d) { , @("$d\uninstall.exe", "$d\ownmcp-desktop.exe`" `"%1`"") }
function Hives($d, $when) { $u = [Disk]::Hive($user, (Marks $d)); $c = [Disk]::Hive($classes, (Marks $d)); Say "$when  NTUSER.DAT | LOG1 | LOG2 [uninstall, scheme]: $u   UsrClass.dat | LOG1 | LOG2 [uninstall, scheme]: $c" }
function Files($d) {
  $links = "$([Environment]::GetFolderPath('Desktop'))\OwnMCP.lnk", "$([Environment]::GetFolderPath('Programs'))\OwnMCP.lnk"
  $all = $links + @("$d\uninstall.exe", "$d\repair.txt") + (Get-ChildItem "$d\guides" -File | ForEach-Object FullName) + (Get-ChildItem $d -File | Where-Object Name -notin 'uninstall.exe', 'repair.txt' | Sort-Object Length | ForEach-Object FullName)
  Say ('files: ' + (($all | ForEach-Object { "$(Split-Path $_ -Leaf)=$([Disk]::Same($_))" }) -join ', '))
}
function Setup($file, $flags) { $t = [Diagnostics.Stopwatch]::StartNew(); $p = Start-Process $file -ArgumentList $flags -PassThru; $null = $p.Handle; $p.WaitForExit(); $script:took = $t.Elapsed.TotalSeconds; $p.ExitCode }
function Remove($d) { Get-Process ownmcp* -ErrorAction SilentlyContinue | Stop-Process -Force; $p = Start-Process "$d\uninstall.exe" -ArgumentList '/S', "_?=$d" -PassThru; $null = $p.Handle; $p.WaitForExit(); Say "removed, exit $($p.ExitCode)"; Start-Sleep 1; Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue }
function Entry { $e = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OwnMCP' -ErrorAction SilentlyContinue; $s = Get-ItemProperty 'HKCU:\Software\Classes\ownmcp\shell\open\command' -ErrorAction SilentlyContinue; "entry $($e.DisplayVersion), scheme $($s.'(default)')" }


foreach ($n in 1..5) {
  foreach ($which in 'without', 'with') {
    $d = "$env:LOCALAPPDATA\OwnMCP-$which$n"
    FlushBoth; Write-VolumeCache C; Hives $d "$which $n before:"
    $code = Setup (Get-Variable $which -ValueOnly) "/S /D=$d"
    Hives $d "$which $n exit $code after $([Math]::Round($took, 1)) s:"
    Files $d; Say (Entry)
    Remove $d
  }
}
Say 'end'
