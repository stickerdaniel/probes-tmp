param([string]$Protection = "as it is")
$ErrorActionPreference = "Continue"
function State($when) {
  "== Defender, $when"
  Get-Service WinDefend, WdNisSvc -ErrorAction SilentlyContinue | Format-Table Name, Status, StartType -AutoSize | Out-String
  Get-MpComputerStatus | Format-List AMRunningMode, AMServiceEnabled, AntivirusEnabled, RealTimeProtectionEnabled, OnAccessProtectionEnabled, IoavProtectionEnabled, BehaviorMonitorEnabled, IsTamperProtected, AntivirusSignatureLastUpdated | Out-String
  Get-MpPreference | Format-List ExclusionPath, ExclusionProcess, ExclusionExtension, DisableRealtimeMonitoring, DisableBehaviorMonitoring, DisableIOAVProtection, MAPSReporting, CloudBlockLevel, SubmitSamplesConsent | Out-String
}
State "as GitHub gives it"
if ($Protection -eq "on") {
  foreach ($key in "HKLM:\SOFTWARE\Policies\Microsoft\Windows Defender", "HKLM:\SOFTWARE\Policies\Microsoft\Windows Defender\Real-Time Protection", "HKLM:\SOFTWARE\Policies\Microsoft\Windows Advanced Threat Protection") {
    if (Test-Path $key) { "policy at $key"; Get-ItemProperty $key | Out-String }
  }
  $held = Get-MpPreference
  foreach ($path in $held.ExclusionPath) { Remove-MpPreference -ExclusionPath $path }
  foreach ($process in $held.ExclusionProcess) { Remove-MpPreference -ExclusionProcess $process }
  foreach ($extension in $held.ExclusionExtension) { Remove-MpPreference -ExclusionExtension $extension }
  Set-MpPreference -DisableRealtimeMonitoring $false -DisableBehaviorMonitoring $false -DisableIOAVProtection $false -DisableScriptScanning $false
  Start-Service WinDefend -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 10
  State "after turning it on"
}
exit 0
