# Installs the Zivon scanner relay on this PC so it starts by itself with Windows.
# Run by double-clicking INSTALL.bat (it asks for administrator permission).
$ErrorActionPreference = "Stop"
$src  = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = "C:\ZivonRelay"
$task = "ZivonScannerRelay"
$cfg  = Get-Content (Join-Path $src "config.json") -Raw | ConvertFrom-Json
$port = [int]$cfg.port

function Say($m) { Write-Host $m }

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Please run INSTALL.bat (right-click > Run as administrator)."
}

# 1. Stop any older copy
if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $task -Confirm:$false
}
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*ZivonRelay*relay.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

# 2. Copy files
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $src "relay.mjs") $dest -Force
if (-not (Test-Path (Join-Path $dest "config.json"))) { Copy-Item (Join-Path $src "config.json") $dest }
Say "Files copied to $dest"

# 3. Node.js (use the installed one, otherwise download a private copy; nothing else on the PC is touched)
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if ($node) {
  $major = [int]((& $node -v).TrimStart("v").Split(".")[0])
  if ($major -lt 20) { $node = $null }
}
if (-not $node) {
  $ver = "v22.12.0"
  $zip = Join-Path $env:TEMP "node-$ver.zip"
  Say "Downloading Node.js $ver (about 30 MB)..."
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest "https://nodejs.org/dist/$ver/node-$ver-win-x64.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive $zip -DestinationPath $dest -Force
  $node = Join-Path $dest "node-$ver-win-x64\node.exe"
  Remove-Item $zip -Force
}
Say "Using Node at $node"

# 4. Firewall: let the scanner reach this PC on the relay port
Get-NetFirewallRule -DisplayName "Zivon scanner relay" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "Zivon scanner relay" -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow -Profile Any | Out-Null

# 5. Start with Windows, restart if it ever stops
$action   = New-ScheduledTaskAction -Execute $node -Argument "`"$dest\relay.mjs`"" -WorkingDirectory $dest
$trigger  = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $settings -User "SYSTEM" -RunLevel Highest | Out-Null
Start-ScheduledTask -TaskName $task
Start-Sleep 3

# 6. Check
try {
  $r = Invoke-WebRequest "http://localhost:$port/status" -UseBasicParsing -TimeoutSec 5
  Say ""; Say "OK: the relay is running."
} catch { Say ""; Say "WARNING: the relay did not answer. See $dest\relay.log"; }

$ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } | Select-Object -ExpandProperty IPAddress
Say ""
Say "Enter these on the scanner (Menu > Comm. > Cloud Server Setting):"
Say "   Server address : $($ips -join '  or  ')   (the one starting with 192.168. or 10.)"
Say "   Server port    : $port"
Say "   HTTPS          : OFF"
Say ""
Say "Tip: give this PC a fixed IP in the router so the address never changes (see SETUP-GUIDE.md)."
