Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Core
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Keys {
  [StructLayout(LayoutKind.Sequential)] struct Key { public ushort vk; public ushort scan; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit, Size = 40)] struct Input { [FieldOffset(0)] public uint type; [FieldOffset(8)] public Key key; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, Input[] inputs, int size);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, uint x, uint y, uint data, IntPtr extra);
  public static void Click(int x, int y) { SetCursorPos(x, y); System.Threading.Thread.Sleep(120); mouse_event(2, 0, 0, 0, IntPtr.Zero); System.Threading.Thread.Sleep(60); mouse_event(4, 0, 0, 0, IntPtr.Zero); }
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct Edges { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Edges edges);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window, IntPtr canvas, uint flags);
  static void Send(ushort vk, ushort scan, uint flags) { var one = new Input { type = 1, key = new Key { vk = vk, scan = scan, flags = flags } }; SendInput(1, new[] { one }, 40); }
  public static void Letter(char letter) { Send(0, letter, 4); Send(0, letter, 6); }
  public static void Press(ushort vk) { Send(vk, 0, 0); Send(vk, 0, 2); }
  public static void WithControl(ushort vk) { Send(17, 0, 0); Press(vk); Send(17, 0, 2); }
}
'@
class Ended : System.Exception { Ended([string]$why) : base($why) {} }
function End-Here([string]$why) { throw [Ended]::new($why) }

[void][Keys]::SetProcessDPIAware()
$root = [System.Windows.Automation.AutomationElement]::RootElement
$any = [System.Windows.Automation.Condition]::TrueCondition
function Kind($type) { New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, $type) }
$edits = Kind ([System.Windows.Automation.ControlType]::Edit)
$documents = Kind ([System.Windows.Automation.ControlType]::Document)
$bars = Kind ([System.Windows.Automation.ControlType]::ToolBar)

$script:handle = 0
$script:mayClose = $false
function Chrome-Window {
  $class = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'Chrome_WidgetWin_1')
  $found = @($root.FindAll('Children', $class) | Where-Object { (Get-Process -Id $_.Current.ProcessId -ErrorAction Ignore).ProcessName -eq 'chrome' })
  if ($script:handle -ne 0) { return @($found | Where-Object { $_.Current.NativeWindowHandle -eq $script:handle })[0] }
  if ($rule.process) { $found = @($found | Where-Object { $_.Current.ProcessId -eq $rule.process }) }
  if ($found.Count -gt 1) { End-Here 'more than one Chrome window is open' }
  if ($found.Count -eq 1) { $script:handle = $found[0].Current.NativeWindowHandle; $found[0] }
}

function Address-Of($window) {
  foreach ($bar in $window.FindAll('Descendants', $bars)) {
    $edit = $bar.FindFirst('Descendants', $edits)
    if ($edit) { return $edit }
  }
}

$buttons = Kind ([System.Windows.Automation.ControlType]::Button)
function Is-Unsafe($window) {
  foreach ($bar in $window.FindAll('Descendants', $bars)) {
    foreach ($button in $bar.FindAll('Descendants', $buttons)) { if ($button.Current.Name -match '^(Not secure|Dangerous)') { return $true } }
  }
  $false
}

function Place-Of($window) {
  $edit = Address-Of $window
  if (-not $edit) { return }
  $text = $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value
  if ($text -eq '') { return }
  if ($text -notmatch '^[a-z]+:') { $text = "$($rule.scheme)://$text" } elseif ($text -notmatch '://') { $text = "$($rule.scheme)://$text" }
  try { [Uri]$text } catch { }
}

function Matches($path, $list) { foreach ($one in $list) { if ($path -eq $one -or ($one.EndsWith('*') -and $path.StartsWith($one.TrimEnd('*')))) { return $true } }; $false }

$texts = Kind ([System.Windows.Automation.ControlType]::Text)
function Speaks-Of($document, $words) {
  $text = (@($document.FindAll('Descendants', $texts) | ForEach-Object { $_.Current.Name }) -join ' ').ToLowerInvariant()
  foreach ($group in $words) { if (-not @(@($group) | Where-Object { $text.Contains($_) }).Count) { return $false } }
  $true
}

function Named($element, $names, $ids) { ($element.Current.Name -and @(@($names) | Where-Object { $element.Current.Name -like $_ }).Count -gt 0) -or ($element.Current.AutomationId -and @(@($ids) | Where-Object { $element.Current.AutomationId -like $_ }).Count -gt 0) }

function Look {
  for ($try = 0; $try -lt 10; $try++) {
    try { return Look-Once } catch {
      $why = $_.Exception; while ($why.InnerException -and $why -isnot [Ended]) { $why = $why.InnerException }
      if ($why -isnot [System.Windows.Automation.ElementNotAvailableException] -and $why -isnot [System.Runtime.InteropServices.COMException]) { throw }
      Start-Sleep -Milliseconds 150
    }
  }
  @{ page = 'loading' }
}

function Look-Once {
  $window = Chrome-Window
  if (-not $window) { return @{ page = 'none' } }
  $place = Place-Of $window
  if (-not $place) { return @{ page = 'loading'; window = $window } }
  if ($place.Scheme -ne $rule.scheme -or $place.Authority -notin $rule.hosts -or ($rule.scheme -eq 'https' -and (Is-Unsafe $window))) { return @{ page = 'elsewhere'; window = $window } }
  $document = $window.FindFirst('Descendants', $documents)
  if (-not $document) { return @{ page = 'loading'; window = $window } }
  $fields = @($document.FindAll('Descendants', $edits) | Where-Object { $_.Current.IsEnabled -and -not $_.Current.IsOffscreen })
  $secret = @($fields | Where-Object { $_.Current.IsPassword })
  $open = @($fields | Where-Object { -not $_.Current.IsPassword })
  $path = $place.AbsolutePath
  $page = Page-Of $path $document $open $secret $place.Authority
  @{ page = $page; window = $window; document = $document; open = $open; secret = $secret }
}

function Settled([string[]]$leaving, [int]$seconds) {
  $until = (Get-Date).AddSeconds($seconds)
  $last = ''; $since = Get-Date
  while ((Get-Date) -lt $until) {
    $seen = Look
    if ($seen.page -ne $last) { $last = $seen.page; $since = Get-Date }
    $held = ((Get-Date) - $since).TotalSeconds
    $calm = if ($seen.page -in 'another', 'elsewhere') { 8 } else { 1.5 }
    if ($script:mayClose -and $seen.page -eq 'none' -and $held -ge 1.5) { return $seen }
    if ($seen.page -notin 'none', 'loading' -and $seen.page -notin $leaving -and $held -ge $calm) { return $seen }
    if ($seen.page -in $leaving -and $held -ge $rule.patience) { return $seen }
    Start-Sleep -Milliseconds 250
  }
  End-Here 'no page settled in time'
}

function In-Front {
  $front = [Keys]::GetForegroundWindow()
  if ($front -eq [IntPtr]::Zero) { return 'no window' }
  try { $one = [System.Windows.Automation.AutomationElement]::FromHandle($front).Current; "a window of $((Get-Process -Id $one.ProcessId -ErrorAction Ignore).ProcessName) of the class $($one.ClassName)" } catch { 'an unknown window' }
}

function Focused-Id { try { [System.Windows.Automation.AutomationElement]::FocusedElement.GetRuntimeId() -join '.' } catch { '' } }

function Write-Into($seen, $field, [string]$text) {
  $handle = [IntPtr]$seen.window.Current.NativeWindowHandle
  for ($try = 0; $try -lt 5 -and [Keys]::GetForegroundWindow() -ne $handle; $try++) {
    [Keys]::Press(18)
    [void][Keys]::SetForegroundWindow($handle)
    Start-Sleep -Milliseconds 400
  }
  $box = $field.Current.BoundingRectangle
  [Keys]::Click([int]($box.Left + $box.Width / 3), [int]($box.Top + $box.Height / 2))
  Start-Sleep -Milliseconds 400
  if ([Keys]::GetForegroundWindow() -ne $handle) { End-Here "the window does not come to the front, $(In-Front) is there" }
  $field.SetFocus()
  Start-Sleep -Milliseconds 300
  $id = $field.GetRuntimeId() -join '.'
  [Keys]::WithControl(65)
  foreach ($letter in $text.ToCharArray()) {
    if ([Keys]::GetForegroundWindow() -ne $handle) { End-Here "another window came to the front, $(In-Front)" }
    for ($look = 0; (Focused-Id) -ne $id; $look++) {
      if ($look -ge 10) { End-Here 'the field lost the focus' }
      Start-Sleep -Milliseconds 100
    }
    if ([Keys]::GetForegroundWindow() -ne $handle) { End-Here "another window came to the front, $(In-Front)" }
    [Keys]::Letter($letter)
    Start-Sleep -Milliseconds (Get-Random -Minimum 40 -Maximum 110)
  }
}
