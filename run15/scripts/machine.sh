set -euo pipefail
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File front/defender.ps1 -Protection "${1:-as it is}" | tee front/out/defender.txt
powershell.exe -NoProfile -NonInteractive -Command "\$run = Start-Process (Get-Item setup-fixed/*-setup.exe).FullName -ArgumentList '/S' -Wait -PassThru; exit \$run.ExitCode"
installed="$(cygpath -u "$LOCALAPPDATA")/OwnMCP"
ls -la "$installed"
test -f "$installed/ownmcp-engine.exe"
cp engine/ownmcp-engine.exe "$installed/ownmcp-engine.exe"
sha256sum "$installed/ownmcp-engine.exe" engine/ownmcp-engine.exe
mkdir -p /c/front
