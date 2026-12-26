param([string]$Start = 'schtasks /run /tn ownmcp-mailbox')
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8
$in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf8)
function Say([string]$words) { [Console]::Out.WriteLine($words); [Console]::Out.Flush() }
function Reach([string]$name) {
  $pipe = New-Object System.IO.Pipes.NamedPipeClientStream('.', $name, 'InOut')
  $pipe.Connect(60000)
  $writer = New-Object System.IO.StreamWriter($pipe, $utf8); $writer.AutoFlush = $true
  @{ reader = (New-Object System.IO.StreamReader($pipe, $utf8)); writer = $writer }
}
$typist = Reach 'ownmcp-typist'
$typist.writer.WriteLine($in.ReadLine()); $typist.writer.WriteLine($in.ReadLine())
while ($null -ne ($line = $typist.reader.ReadLine())) {
  if ($line -eq 'typed the name and the password') { $since = Get-Date }
  Say $line
  if ($line -eq 'asks for a code') {
    Start-Process conhost.exe -ArgumentList '--headless', 'cmd.exe', '/c', $Start -WindowStyle Hidden
    $mailbox = Reach 'ownmcp-mailbox'
    $mailbox.writer.WriteLine($in.ReadLine()); $mailbox.writer.WriteLine($in.ReadLine()); $mailbox.writer.WriteLine($since.ToString('o'))
    $code = 'none'
    while ($null -ne ($word = $mailbox.reader.ReadLine())) { if ($word -like 'code *') { $code = $word.Substring(5) } else { Say $word } }
    $typist.writer.WriteLine($code)
    $code = $null; $word = $null
  }
  if ($line -like 'stopped:*' -or $line -like 'signed in*' -or $line -eq 'the window closed by itself') { break }
}
