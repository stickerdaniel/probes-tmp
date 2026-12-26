$setup = Get-ChildItem "$env:PACKAGE\nsis\*-setup.exe" | Select-Object -First 1
$copy = "$env:USERPROFILE\Downloads\$($setup.Name)"
New-Item -ItemType Directory -Force "$env:USERPROFILE\Downloads" | Out-Null
Copy-Item $setup.FullName $copy
Set-Content -Path $copy -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3"
Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer" -Name SmartScreenEnabled -ErrorAction SilentlyContinue | Format-List SmartScreenEnabled
Get-AuthenticodeSignature $copy | Format-List Status, StatusMessage
explorer.exe $copy
Start-Sleep 15
& "$PSScriptRoot\shot.ps1" "warning"
Get-Process | Where-Object { $_.MainWindowTitle } | Format-Table Name, MainWindowTitle
Get-Process smartscreen, "OwnMCP*" -ErrorAction SilentlyContinue | Format-Table Name, Id
Get-Process "OwnMCP*" -ErrorAction SilentlyContinue | Stop-Process -Force
