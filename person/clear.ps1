$rule = [pscustomobject]@{ scheme = 'http'; hosts = @() }
function Page-Of { 'another' }
. "$PSScriptRoot\window.ps1"
for ($try = 1; $try -le 6; $try++) {
  Get-Process WWAHost, UserOOBEBroker, WebExperienceHostApp, CloudExperienceHostBroker, oobe*, wsl -ErrorAction Ignore | Stop-Process -Force
  Start-Sleep -Seconds 4
  if ((In-Front) -like '*CoreWindow') { [Keys]::Press(27); Start-Sleep -Seconds 2 }
  "try $try, in front: $(In-Front)"
  if ((In-Front) -notlike '*CoreWindow') { break }
}
