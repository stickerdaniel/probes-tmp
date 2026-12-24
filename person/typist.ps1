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

function Keep-Picture([string]$user) {
  $window = Chrome-Window
  if (-not $window) { return }
  $handle = [IntPtr]$window.Current.NativeWindowHandle
  Bring-Up $handle
  if ([Keys]::GetForegroundWindow() -ne $handle) { return }
  $document = $window.FindFirst('Descendants', $documents)
  if (-not $document) { return }
  $name = $user.Split('@')[0]
  $area = $document.Current.BoundingRectangle
  $image = New-Object System.Drawing.Bitmap ([int]$area.Width), ([int]$area.Height)
  $brush = [System.Drawing.Graphics]::FromImage($image)
  $brush.CopyFromScreen([int]$area.Left, [int]$area.Top, 0, 0, $image.Size)
  foreach ($one in $document.FindAll('Descendants', $any)) {
    $kind = $one.Current.ControlType.ProgrammaticName.Split('.')[1]; $words = $one.Current.Name
    $speaks = $kind -in 'Text', 'Hyperlink', 'Button', 'ListItem', 'Header', 'HeaderItem' -and ($words -match '@|\d{2}' -or $words.Contains($name))
    if ($kind -in 'Edit', 'Image', 'ComboBox' -or $speaks) { $b = $one.Current.BoundingRectangle; if (-not $b.IsEmpty) { $brush.FillRectangle([System.Drawing.Brushes]::Black, [int]($b.Left - $area.Left - 3), [int]($b.Top - $area.Top - 3), [int]$b.Width + 6, [int]$b.Height + 6) } }
  }
  if ([Keys]::GetForegroundWindow() -ne $handle) { return }
  $image.Save("$PSScriptRoot\unknown.png", [System.Drawing.Imaging.ImageFormat]::Png)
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
  if ($seen.page -ne 'done') { End-Here 'the site asks for something else' }
  $step = 'closing'
  [void][Keys]::PostMessage([IntPtr]$seen.window.Current.NativeWindowHandle, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
  Say 'signed in, window closed'
} catch {
  $why = $_.Exception; while ($why.InnerException -and $why -isnot [Ended]) { $why = $why.InnerException }
  if ($step -in 'window', 'answer', 'answer to the code') { try { Keep-Picture $user } catch { Say "no picture, an error of the kind $($_.Exception.GetType().Name)" } }
  if ($why -is [Ended]) { Say "stopped: $($why.Message)" } else { Say "stopped: an error of the kind $($why.GetType().Name) at the step $step" }
} finally {
  $password = $null; $code = $null
  try { $pipe.WaitForPipeDrain() } catch { }
  $pipe.Dispose()
}
