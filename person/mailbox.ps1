param([string]$Rules)
$ErrorActionPreference = 'Stop'
$step = 'start'
. "$PSScriptRoot\window.ps1"
$rule = Get-Content $Rules -Raw | ConvertFrom-Json
$owner = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$security = New-Object System.IO.Pipes.PipeSecurity
$security.AddAccessRule((New-Object System.IO.Pipes.PipeAccessRule($owner, 'FullControl', 'Allow')))
$pipe = New-Object System.IO.Pipes.NamedPipeServerStream('ownmcp-mailbox', 'InOut', 1, 'Byte', 'None', 4096, 4096, $security)
$pipe.WaitForConnection()
$utf8 = New-Object System.Text.UTF8Encoding($false)
$reader = New-Object System.IO.StreamReader($pipe, $utf8)
$writer = New-Object System.IO.StreamWriter($pipe, $utf8)
$writer.AutoFlush = $true
function Say([string]$words) { $writer.WriteLine($words) }
$items = Kind ([System.Windows.Automation.ControlType]::ListItem)
$folder = "$env:LOCALAPPDATA\Temp\ownmcp-mailbox-$([guid]::NewGuid().ToString('N'))"
$chrome = $null

function Page-Of($path, $document, $open, $secret) {
  if ($secret.Count -eq 1 -and $open.Count -eq 0 -and (Matches $path $rule.secret)) { return 'secret' }
  if ($secret.Count -eq 0 -and $open.Count -eq 1 -and (Matches $path $rule.name)) { return 'name' }
  if ($secret.Count -eq 0 -and $open.Count -eq 0 -and (Matches $path $rule.secret) -and (Speaks-Of $document $rule.stay)) { return 'stay' }
  if ($secret.Count -eq 0 -and (Matches $path $rule.done)) { return 'done' }
  'another'
}

function Search-Field($seen) { @($seen.window.FindAll('Descendants', $edits) | Where-Object { $_.Current.Name -like 'Search*' -and -not $_.Current.IsOffscreen })[0] }

function Shows($document, $names) {
  foreach ($name in $names) {
    $exact = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $name, [System.Windows.Automation.PropertyConditionFlags]::IgnoreCase)
    if ($document.FindFirst('Descendants', $exact)) { return $true }
  }
  $false
}

function Newest-From($seen, [datetime]$since) {
  foreach ($item in $seen.document.FindAll('Descendants', $items)) {
    $name = $item.Current.Name
    if ($name -notmatch $rule.sender) { continue }
    if ($name -notmatch '(?<!\d)(\d{1,2}):(\d{2})\s?(AM|PM)?') { continue }
    $at = [datetime]::Today.AddHours(([int]$Matches[1] % 12) + $(if ($Matches[3] -eq 'PM' -or (-not $Matches[3] -and [int]$Matches[1] -ge 12)) { 12 } else { 0 })).AddMinutes([int]$Matches[2])
    $late = (($at - $since).TotalMinutes % 30 + 30) % 30
    if ($late -le 6 -or $late -ge 29) { return $item }
    return
  }
}

try {
  $step = 'reading'
  $user = $reader.ReadLine(); $password = $reader.ReadLine(); $since = [datetime]::Parse($reader.ReadLine())
  if (-not $user -or -not $password) { End-Here 'the name or the password of the mailbox is missing' }
  $step = 'window'
  $program = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
  $chrome = Start-Process $program -PassThru -ArgumentList "--user-data-dir=$folder", '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-save-password-bubble', '--lang=en-US', '--new-window', $rule.open
  $rule | Add-Member process $chrome.Id
  $seen = Settled @() 90
  if ($seen.page -ne 'name') { End-Here 'the mailbox shows another page than its sign-in' }
  $step = 'name'
  Write-Into $seen $seen.open[0] $user
  if ((Look).page -ne 'name') { End-Here 'the page of the mailbox changed while typing' }
  [Keys]::Press(13)
  $seen = Settled @('name') 40
  if ($seen.page -ne 'secret') { End-Here 'the mailbox asks for something else than the password' }
  $step = 'password'
  Write-Into $seen $seen.secret[0] $password
  $password = $null
  if ((Look).page -ne 'secret') { End-Here 'the page of the mailbox changed while typing' }
  [Keys]::Press(13)
  $seen = Settled @('secret') 40
  if ($seen.page -eq 'secret') { End-Here 'the mailbox refused the password' }
  if ($seen.page -eq 'stay') {
    $no = @($seen.document.FindAll('Descendants', $buttons) | Where-Object { $_.Current.Name -eq 'No' })
    if ($no.Count -ne 1) { End-Here 'the mailbox asks for something else' }
    $no[0].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    $seen = Settled @('stay') 60
  }
  if ($seen.page -ne 'done') { End-Here 'the mailbox asks for something else' }
  $code = $null
  for ($try = 0; $try -lt 6 -and -not $code; $try++) {
    $step = 'search'
    $seen = Look
    if ($seen.page -ne 'done') { End-Here 'the mailbox changed its page' }
    $field = Search-Field $seen
    if (-not $field) { End-Here 'the mailbox has no search field' }
    Write-Into $seen $field $rule.query
    [Keys]::Press(13)
    $until = (Get-Date).AddSeconds(20)
    do { Start-Sleep -Milliseconds 500; $seen = Look } until (($seen.page -eq 'done' -and (Shows $seen.document $rule.results)) -or (Get-Date) -gt $until)
    if ((Get-Date) -gt $until) { End-Here 'the search gave no page of results' }
    $step = 'result'
    $mail = Newest-From $seen $since
    if (-not $mail) { Start-Sleep -Seconds 10; continue }
    if ($mail.Current.Name -match '(?<!\d)(\d{6})(?!\d)') { $code = $Matches[1]; $how = 'from its subject'; break }
    $step = 'mail'
    $mail.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    $until = (Get-Date).AddSeconds(20)
    while (-not $code -and (Get-Date) -lt $until) {
      Start-Sleep -Milliseconds 500
      $seen = Look
      $body = @($seen.window.FindAll('Descendants', (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $rule.body))))[0]
      if ($body) { $text = (@($body.FindAll('Descendants', $texts) | ForEach-Object { $_.Current.Name }) -join ' '); if ($text -match '(?<!\d)(\d{6})(?!\d)') { $code = $Matches[1]; $how = 'from the one opened mail' } }
    }
    if (-not $code) { End-Here 'the mail holds no code' }
  }
  if (-not $code) { End-Here 'no mail came' }
  Say "code $code"
  Say "took the code $how"
} catch {
  $why = $_.Exception; while ($why.InnerException -and $why -isnot [Ended]) { $why = $why.InnerException }
  if ($why -is [Ended]) { Say "stopped: $($why.Message)" } else { Say "stopped: an error of the kind $($why.GetType().Name) at the step $step of the mailbox" }
} finally {
  $ErrorActionPreference = 'Continue'
  $password = $null; $code = $null; $text = $null
  if ($chrome) { cmd.exe /c "taskkill /T /F /PID $($chrome.Id) >nul 2>&1" }
  for ($i = 0; $i -lt 20 -and (Test-Path $folder); $i++) { Remove-Item $folder -Recurse -Force -ErrorAction Ignore; Start-Sleep -Milliseconds 500 }
  if (Test-Path $folder) { Say 'the browser folder of the mailbox is still there' } else { Say 'the browser folder of the mailbox is deleted' }
  try { $pipe.WaitForPipeDrain() } catch { }
  $pipe.Dispose()
}
