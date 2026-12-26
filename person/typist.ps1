param([string]$Rules)
$ErrorActionPreference = 'Stop'
$step = 'start'
. "$PSScriptRoot\window.ps1"
Add-Type -AssemblyName System.Drawing
$rule = Get-Content $Rules -Raw -Encoding UTF8 | ConvertFrom-Json
$owner = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$security = New-Object System.IO.Pipes.PipeSecurity
$security.AddAccessRule((New-Object System.IO.Pipes.PipeAccessRule($owner, 'FullControl', 'Allow')))
$pipe = New-Object System.IO.Pipes.NamedPipeServerStream('ownmcp-typist', 'InOut', 1, 'Byte', 'None', 4096, 4096, $security)
$pipe.WaitForConnection()
$utf8 = New-Object System.Text.UTF8Encoding($false)
$reader = New-Object System.IO.StreamReader($pipe, $utf8)
$writer = New-Object System.IO.StreamWriter($pipe, $utf8)
$writer.AutoFlush = $true
function Say([string]$words) { $writer.WriteLine($words) }
function Page-Of($path, $document, $open, $secret) {
  if ((Matches $path $rule.form) -and $secret.Count -eq 1 -and $open.Count -eq 1) { return 'form' }
  if ((Matches $path $rule.code) -and $secret.Count -eq 0 -and $open.Count -eq 1 -and (Speaks-Of $document $rule.words)) { return 'code' }
  if ((Matches $path $rule.done) -and $secret.Count -eq 0) { return 'done' }
  if (Matches $path $rule.start) { return 'start' }
  'another'
}

function Print-Of([IntPtr]$handle) {
  $edges = New-Object Keys+Edges
  if (-not [Keys]::GetWindowRect($handle, [ref]$edges)) { return }
  $print = New-Object System.Drawing.Bitmap ($edges.Right - $edges.Left), ($edges.Bottom - $edges.Top)
  $brush = [System.Drawing.Graphics]::FromImage($print)
  $canvas = $brush.GetHdc()
  $done = [Keys]::PrintWindow($handle, $canvas, 2)
  $brush.ReleaseHdc($canvas)
  if ($done) { @{ image = $print; left = $edges.Left; top = $edges.Top } }
}

function Keep-Picture([string]$user) {
  $window = Chrome-Window
  if (-not $window) { return }
  $document = $window.FindFirst('Descendants', $documents)
  if (-not $document) { return }
  $print = Print-Of ([IntPtr]$window.Current.NativeWindowHandle)
  if (-not $print) { return }
  $name = $user.Split('@')[0]
  $area = $document.Current.BoundingRectangle
  $whole = New-Object System.Drawing.Rectangle 0, 0, ([int]$area.Width), ([int]$area.Height)
  $picture = New-Object System.Drawing.Bitmap $whole.Width, $whole.Height
  $brush = [System.Drawing.Graphics]::FromImage($picture)
  $brush.Clear([System.Drawing.Color]::Black)
  $hidden = @()
  foreach ($one in $document.FindAll('Descendants', $any)) {
    $kind = $one.Current.ControlType.ProgrammaticName.Split('.')[1]; $words = "$($one.Current.Name)"; $b = $one.Current.BoundingRectangle
    if ($b.IsEmpty -or $one.Current.IsOffscreen) { continue }
    $place = [System.Drawing.Rectangle]::Intersect($whole, (New-Object System.Drawing.Rectangle ([int]($b.Left - $area.Left)), ([int]($b.Top - $area.Top)), ([int]$b.Width), ([int]$b.Height)))
    if ($place.IsEmpty) { continue }
    if ($kind -in 'Edit', 'Image', 'ComboBox' -or $words -match '@|\d{2}' -or $words.Contains($name)) { if ($kind -notin 'Document', 'Group', 'Pane', 'Custom') { $hidden += $place }; continue }
    if ($kind -notin 'Text', 'Button', 'Hyperlink' -or -not $words.Trim()) { continue }
    $from = New-Object System.Drawing.Rectangle ($place.X + [int]($area.Left - $print.left)), ($place.Y + [int]($area.Top - $print.top)), $place.Width, $place.Height
    $brush.DrawImage($print.image, $place, $from, [System.Drawing.GraphicsUnit]::Pixel)
  }
  foreach ($place in $hidden) { $place.Inflate(3, 3); $brush.FillRectangle([System.Drawing.Brushes]::Black, $place) }
  $picture.Save("$PSScriptRoot\unknown.png", [System.Drawing.Imaging.ImageFormat]::Png)
  Say 'kept a picture without inputs'
}

try {
  $step = 'reading'
  $user = $reader.ReadLine(); $password = $reader.ReadLine()
  if (-not $user -or -not $password) { End-Here 'the name or the password is missing' }
  Say 'ready'
  $step = 'window'
  $seen = Settled @() 180
  if ($seen.page -eq 'start') {
    $step = 'address'
    $edit = Address-Of $seen.window
    Write-Into $seen $edit "$($rule.scheme)://$($rule.hosts[0])$($rule.form[0])"
    [Keys]::Press(13)
    $seen = Settled @('start') 40
  }
  if ($seen.page -eq 'done') { End-Here 'somebody is signed in already' }
  if ($seen.page -ne 'form') { End-Here 'the sign-in form is not there' }
  $step = 'form'
  Write-Into $seen $seen.open[0] $user
  $again = Look
  if ($again.page -ne 'form') { End-Here 'the page changed while typing' }
  Write-Into $again $again.secret[0] $password
  $password = $null
  if ((Look).page -ne 'form') { End-Here 'the page changed while typing' }
  [Keys]::Press(13)
  Say 'typed the name and the password'
  $step = 'answer'
  $script:mayClose = $true
  $seen = Settled @('form') 60
  if ($seen.page -eq 'form') { End-Here 'the form came back' }
  if ($seen.page -eq 'code') {
    Say 'asks for a code'
    $step = 'code'
    $code = $reader.ReadLine()
    if ($code -notmatch '^\d{4,8}$') { End-Here 'no code came' }
    $seen = Look
    if ($seen.page -ne 'code') { End-Here 'the page changed before the code' }
    Write-Into $seen $seen.open[0] $code
    $code = $null
    [Keys]::Press(13)
    Say 'typed the code'
    $step = 'answer to the code'
    $seen = Settled @('code') 60
    if ($seen.page -eq 'code') { End-Here 'the code was refused' }
  }
  if ($seen.page -notin 'done', 'none') { End-Here 'the site asks for something else' }
  $step = 'closing'
  $until = (Get-Date).AddSeconds(40)
  while ((Look).page -ne 'none' -and (Get-Date) -lt $until) { Start-Sleep -Milliseconds 300 }
  if ((Look).page -eq 'none') { Say 'the window closed by itself'; return }
  [void][Keys]::PostMessage([IntPtr]$seen.window.Current.NativeWindowHandle, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
  Say 'signed in, window closed'
} catch {
  $why = $_.Exception; while ($why.InnerException -and $why -isnot [Ended]) { $why = $why.InnerException }
  if ($step -in 'window', 'address', 'form', 'answer', 'answer to the code') { try { Keep-Picture $user } catch { Say "no picture, an error of the kind $($_.Exception.GetType().Name)" } }
  if ($why -is [Ended]) { Say "stopped: $($why.Message)" } else { Say "stopped: an error of the kind $($why.GetType().Name) at the step $step" }
} finally {
  $password = $null; $code = $null
  try { $pipe.WaitForPipeDrain() } catch { }
  $pipe.Dispose()
}
