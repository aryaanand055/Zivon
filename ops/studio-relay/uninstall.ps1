$ErrorActionPreference = "SilentlyContinue"
Stop-ScheduledTask -TaskName ZivonScannerRelay
Unregister-ScheduledTask -TaskName ZivonScannerRelay -Confirm:$false
Get-NetFirewallRule -DisplayName "Zivon scanner relay" | Remove-NetFirewallRule
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*ZivonRelay*relay.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Remove-Item C:\ZivonRelay -Recurse -Force
Write-Host "Zivon scanner relay removed."
