# One-click starter for Zivon on this PC: Docker -> Postgres -> API (4000) -> web (3000) -> browser.
# Safe to run repeatedly; anything already running is left alone. Log: .local\start-zivon.log
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$local = Join-Path $root ".local"
New-Item -ItemType Directory -Force $local | Out-Null
$log = Join-Path $local "start-zivon.log"
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
$env:Path = "$local\pnpm\node_modules\.bin;$env:ProgramFiles\nodejs;$env:ProgramFiles\Docker\Docker\resources\bin;$env:ProgramFiles\Git\cmd;" + $env:Path
Set-Location $root

function Say($m) { $l = "$(Get-Date -Format 'HH:mm:ss') $m"; Write-Host $l; Add-Content $log $l -Encoding utf8 }
function Up($port) { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }
function DockerOk { docker info *> $null; return ($LASTEXITCODE -eq 0) }

Say "=== Starting Zivon ==="

# 1. Docker Desktop
if (-not (DockerOk)) {
  if (-not (Get-Process "Docker Desktop" -ErrorAction SilentlyContinue)) {
    Say "Starting Docker Desktop..."
    Start-Process "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
  }
  Say "Waiting for Docker to be ready (can take a minute or two)..."
  for ($i = 0; $i -lt 90 -and -not (DockerOk); $i++) { Start-Sleep 2 }
  if (-not (DockerOk)) { Say "ERROR: Docker did not become ready in 3 minutes. Open Docker Desktop, then run this again."; exit 1 }
}
Say "Docker is ready."

# 2. Database
docker compose up -d db *> $null
Say "Waiting for the database..."
for ($i = 0; $i -lt 30; $i++) {
  docker compose exec -T db pg_isready *> $null
  if ($LASTEXITCODE -eq 0) { break }
  Start-Sleep 2
}
if ($LASTEXITCODE -ne 0) { Say "ERROR: database did not become ready. Check Docker Desktop." ; exit 1 }
Say "Database is up."

# 3. Build anything missing (first run only)
if (-not (Test-Path "$root\apps\api\dist\main.js")) {
  Say "API not built yet, building (first run)..."
  cmd /c "pnpm install && pnpm --filter @zivon/shared build && pnpm --filter @zivon/api build" 2>&1 | Add-Content $log
}

# 4. API and web
function Start-Svc($name, $port, $dir, $nodeArgs) {
  if (Up $port) { Say "$name already running on port $port."; return }
  Say "Starting $name..."
  Start-Process "$env:ProgramFiles\nodejs\node.exe" -ArgumentList $nodeArgs -WorkingDirectory (Join-Path $root $dir) -WindowStyle Hidden `
    -RedirectStandardOutput "$local\$name.log" -RedirectStandardError "$local\$name.err.log"
  for ($i = 0; $i -lt 45 -and -not (Up $port); $i++) { Start-Sleep 2 }
  if (Up $port) { Say "$name is up." } else { Say "ERROR: $name did not start, see .local\$name.err.log"; exit 1 }
}
Start-Svc 'api' 4000 'apps\api' 'dist/main.js'
Start-Svc 'web' 3000 'apps\web' 'node_modules/next/dist/bin/next dev -p 3000'

# 5. Open the app
Say "Zivon is running. Opening http://localhost:3000"
Start-Process "http://localhost:3000"
Start-Sleep 3
