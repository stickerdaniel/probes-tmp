$ErrorActionPreference = 'Continue'
$base = 'https://downloads.claude.ai/releases/win32/x64/19.39161.7/Claude-8886f361d995f1da5d3c7526d77094a0002371a4'
$sums = @{ exe = '02B453A87187EF5A3EF0D542022804F584D848EF576F74C03C21F6DCF70A546E'; msix = 'E326EE83884570E70643DA1A87E19F128F3530CA4117310FAACA918605D2BF10' }
foreach ($kind in 'exe', 'msix') {
  curl.exe -fsSL -o "$env:RUNNER_TEMP\claude.$kind" "$base.$kind"
  $sum = (Get-FileHash "$env:RUNNER_TEMP\claude.$kind" -Algorithm SHA256).Hash
  Write-Output "RESULT $kind sha256 $($sum -eq $sums[$kind])"
  if ($sum -ne $sums[$kind]) { exit 1 }
}
$old = "$env:APPDATA\Claude"; $new = "$env:LOCALAPPDATA\Claude-Data"; $package = "$env:LOCALAPPDATA\Packages\Claude_pzs8sxrjxfjjc"
$extension = 'Claude Extensions\local.mcpb.ownmcp.ownmcp\manifest.json'
function Stop-Claude { Get-Process claude -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 4 }
function Report($label, $since) {
  Get-CimInstance Win32_Process -Filter "name='claude.exe'" | ForEach-Object {
    $data = if ($_.CommandLine -match '--user-data-dir=("[^"]+"|\S+)') { $Matches[1] } else { 'none named' }
    "RESULT $label process $($_.ExecutablePath) data $data"
  } | Select-Object -Unique
  foreach ($place in $old, $new, $package, "$env:LOCALAPPDATA\Claude") {
    $files = @(Get-ChildItem $place -Recurse -Force -File -ErrorAction SilentlyContinue)
    $fresh = @($files | Where-Object { $_.LastWriteTime -ge $since -or $_.CreationTime -ge $since })
    Write-Output "RESULT $label $place exists $(Test-Path $place) files $($files.Count) written since the start $($fresh.Count)"
    $fresh | Select-Object -First 25 | ForEach-Object { "  WRITTEN $label $($_.FullName)" }
  }
  Get-ChildItem $old, $new, $package -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -in 'claude_desktop_config.json', 'manifest.json', 'Claude Extensions', 'extensions-installations.json' -or $_.Name -like '.user-data-*' } | Where-Object { $_.FullName -notmatch 'Cache\\|Code Cache' } | ForEach-Object {
    "RESULT $label found $($_.FullName)"
    if (-not $_.PSIsContainer -and ($_.Name -eq 'claude_desktop_config.json' -or $_.Name -like '.user-data-*')) { "  TEXT $label $((Get-Content $_.FullName -Raw) -replace '\s+', ' ')" }
  }
}
Start-Process "$env:RUNNER_TEMP\claude.exe" -ArgumentList '--silent' -Wait
$began = Get-Date
Start-Process "$env:LOCALAPPDATA\AnthropicClaude\claude.exe"; Start-Sleep 20
Report 'exe' $began
Stop-Claude
New-Item -ItemType Directory -Force (Split-Path "$old\$extension") | Out-Null
'{"manifest_version":"0.3","name":"ownmcp","version":"0.0.1","server":{"type":"binary","entry_point":"C:\\none.exe","mcp_config":{"command":"C:\\none.exe","args":[]}}}' | Set-Content "$old\$extension"
'{"mcpServers":{"probe-old-folder":{"command":"C:\\none.exe","args":[]}}}' | Set-Content "$old\claude_desktop_config.json"
if ($env:KIND -eq 'removed') {
  Start-Process "$env:LOCALAPPDATA\AnthropicClaude\Update.exe" -ArgumentList '--uninstall', '-s' -Wait; Start-Sleep 8
  Stop-Claude
}
Write-Output "RESULT exe there $(Test-Path "$env:LOCALAPPDATA\AnthropicClaude\claude.exe"), old settings there $(Test-Path "$old\claude_desktop_config.json"), old extension there $(Test-Path "$old\$extension")"
Add-AppxPackage -Path "$env:RUNNER_TEMP\claude.msix"
$app = "$env:LOCALAPPDATA\Microsoft\WindowsApps\Claude_pzs8sxrjxfjjc\claude-desktop.exe"
foreach ($label in 'msix first', 'msix second') {
  $began = Get-Date; Start-Sleep 1
  Start-Process $app; Start-Sleep 35
  Report $label $began
  Stop-Claude
}
exit 0
