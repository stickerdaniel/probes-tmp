param($label)
$place = "$env:LOCALAPPDATA\OwnMCP"
function Stop-App { taskkill /F /T /IM ownmcp-desktop.exe 2>$null | Out-Null; taskkill /F /T /IM ownmcp-engine.exe 2>$null | Out-Null; Start-Sleep 3 }
function Shown { @(Get-Process ownmcp-desktop -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }).Count }
function Apps { @(Get-Process ownmcp-desktop -ErrorAction SilentlyContinue).Count }
Stop-App
$terminal = Start-Process cmd.exe -ArgumentList '/k', "`"$place\ownmcp.exe`" status show" -PassThru
Start-Sleep 12
"$label after the command in its own terminal: apps $(Apps), windows shown $(Shown), terminal open $(-not $terminal.HasExited)"
taskkill /PID $terminal.Id | Out-Null
Start-Sleep 4
if (-not $terminal.HasExited) { "$label the close request did not end the terminal, ending it"; taskkill /F /PID $terminal.Id | Out-Null; Start-Sleep 2 }
"$label after the terminal closed: terminal open $(-not $terminal.HasExited), apps $(Apps), windows shown $(Shown)"
Start-Process "$place\ownmcp-desktop.exe"
Start-Sleep 8
"$label after the app is opened again: apps $(Apps), windows shown $(Shown)"
Stop-App
exit 0
