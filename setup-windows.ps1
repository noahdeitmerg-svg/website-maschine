# One-time local setup on Windows (PowerShell). Run inside the website-maschine folder:
#   powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
$ErrorActionPreference = 'Stop'
function Need($cmd, $winget) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "Installiere $winget ..."
    winget install --id $winget -e --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  }
}
Need git 'Git.Git'
Need node 'OpenJS.NodeJS.LTS'
$v = [version]((node -v).TrimStart('v'))
if ($v -lt [version]'22.18.0') { throw "Node $v ist zu alt (mind. 22.18). Bitte 'winget upgrade OpenJS.NodeJS.LTS' ausführen." }
npm install
npx playwright install chromium
if (-not (Test-Path .env)) { Copy-Item .env.example .env; Write-Host '.env angelegt – Werte bitte selbst eintragen (notepad .env).' }
npm run db:init
npm test
Write-Host "`nFertig. Jetzt Claude Code in diesem Ordner öffnen und sagen: 'Website für <Laden> in <Stadt>'."
