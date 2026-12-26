$ErrorActionPreference = 'Continue'
$file = "$env:RUNNER_TEMP\claude.msix"
curl.exe -fsSL -o $file 'https://downloads.claude.ai/releases/win32/x64/19.39161.7/Claude-8886f361d995f1da5d3c7526d77094a0002371a4.msix'
$sum = (Get-FileHash $file -Algorithm SHA256).Hash
Write-Output "RESULT sha256 $sum"
if ($sum -ne 'E326EE83884570E70643DA1A87E19F128F3530CA4117310FAACA918605D2BF10') { exit 1 }
Add-AppxPackage -Path $file
$app = "$env:LOCALAPPDATA\Microsoft\WindowsApps\Claude_pzs8sxrjxfjjc\claude-desktop.exe"
Start-Process $app; Start-Sleep 30
$family = "$env:LOCALAPPDATA\Packages\Claude_pzs8sxrjxfjjc"
Get-ChildItem $env:APPDATA, $env:LOCALAPPDATA, $env:USERPROFILE, $env:ProgramData, $family, "$family\LocalCache", "$family\LocalCache\Roaming", "$family\LocalCache\Local" -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'claude|anthropic' -or $_.FullName -like "$family*" } | ForEach-Object { "RESULT folder $($_.FullName)" }
Get-ChildItem $env:USERPROFILE, $env:ProgramData -Recurse -Force -Include 'claude_desktop_config.json', 'Local State', 'Claude Extensions', 'extensions-installations.json', '.user-data-left*', 'extensions-blocklist.json' -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match 'claude' } | ForEach-Object { "RESULT found $($_.FullName) attributes $($_.Attributes)" }
Get-ChildItem "$family\LocalCache\Roaming\Claude" -Force -Filter '.user-data-left*' -ErrorAction SilentlyContinue | ForEach-Object { "RESULT marker length $($_.Length)"; if (-not $_.PSIsContainer) { Get-Content $_.FullName -TotalCount 20 | ForEach-Object { "RESULT marker text $_" } } }
Get-CimInstance Win32_Process -Filter "name='claude.exe'" | ForEach-Object { if ($_.CommandLine -match '--user-data-dir=("[^"]+"|\S+)') { "RESULT user data $($Matches[1])" } } | Select-Object -Unique
Get-Process claude -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
exit 0
