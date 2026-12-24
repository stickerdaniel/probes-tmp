$rule = [pscustomobject]@{ scheme = 'http'; hosts = @() }
function Page-Of { 'another' }
. "$PSScriptRoot\window.ps1"
function Windows-Now([string]$when) {
  "$when front: $(In-Front)"
  foreach ($one in $root.FindAll('Children', $any)) { $c = $one.Current; $b = $c.BoundingRectangle; "$when window: $((Get-Process -Id $c.ProcessId -ErrorAction Ignore).ProcessName) $($c.ClassName) $($b.Left),$($b.Top) $($b.Width)x$($b.Height) offscreen $($c.IsOffscreen)" }
}
"session $((Get-Process -Id $PID).SessionId), user interactive $([Environment]::UserInteractive)"
Add-Type -AssemblyName System.Windows.Forms
"screen $([System.Windows.Forms.Screen]::PrimaryScreen.Bounds)"
Windows-Now 'before'
Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -or $_.ProcessName -match 'Host|OOBE' } | ForEach-Object { "process $($_.ProcessName)" }
Get-Process WWAHost, UserOOBEBroker, WebExperienceHostApp, CloudExperienceHostBroker, oobe* -ErrorAction Ignore | Stop-Process -Force
Start-Sleep -Seconds 4
"after the first-run screen: $(In-Front)"
[Keys]::Press(27); Start-Sleep -Seconds 2
"after Escape: $(In-Front)"
Get-Process SearchHost, StartMenuExperienceHost -ErrorAction Ignore | Stop-Process -Force
Start-Sleep -Seconds 4
"after the search: $(In-Front)"
Start-Process 'C:\Program Files\Google\Chrome\Application\chrome.exe' -ArgumentList '--user-data-dir=C:\run\front', '--no-first-run', '--no-default-browser-check', 'about:blank'
Start-Sleep -Seconds 8
Windows-Now 'chrome'
$class = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'Chrome_WidgetWin_1')
$window = @($root.FindAll('Children', $class))[0]
$handle = [IntPtr]$window.Current.NativeWindowHandle
[Keys]::Press(18); "set $([Keys]::SetForegroundWindow($handle))"; Start-Sleep -Milliseconds 500; "after set: $(In-Front)"
$b = $window.Current.BoundingRectangle
[Keys]::Click([int]($b.Left + $b.Width / 2), [int]($b.Top + 60)); Start-Sleep -Milliseconds 500; "after click: $(In-Front)"
$at = [System.Windows.Automation.AutomationElement]::FromPoint((New-Object System.Windows.Point(($b.Left + $b.Width / 2), ($b.Top + 60)))).Current
"at the point: $((Get-Process -Id $at.ProcessId -ErrorAction Ignore).ProcessName) $($at.ClassName)"
Add-Type -AssemblyName System.Drawing
$area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$image = New-Object System.Drawing.Bitmap $area.Width, $area.Height
[System.Drawing.Graphics]::FromImage($image).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
$small = New-Object System.Drawing.Bitmap $image, ([int]($area.Width / 2)), ([int]($area.Height / 2))
$stream = New-Object System.IO.MemoryStream
$small.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
'IMAGE'; [Convert]::ToBase64String($stream.ToArray(), 'InsertLineBreaks'); 'IMAGEEND'
Get-Process chrome -ErrorAction Ignore | Stop-Process -Force
