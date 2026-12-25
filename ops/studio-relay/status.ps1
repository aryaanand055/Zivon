# Shows whether the relay is running and the last log lines.
$t = Get-ScheduledTask -TaskName ZivonScannerRelay -ErrorAction SilentlyContinue
if (-not $t) { Write-Host "Not installed. Run INSTALL.bat."; exit }
Write-Host "Task state: $($t.State)"
try { (Invoke-WebRequest "http://localhost:4000/status" -UseBasicParsing -TimeoutSec 5).Content } catch { Write-Host "Relay is NOT answering on port 4000." }
Write-Host "`nLast log lines:"
Get-Content C:\ZivonRelay\relay.log -Tail 15 -ErrorAction SilentlyContinue
