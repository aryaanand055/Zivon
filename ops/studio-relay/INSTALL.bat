@echo off
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -Command & {try { & %~dp0install.ps1 } catch { Write-Host $_ -ForegroundColor Red }; Read-Host Press Enter to close}'"
