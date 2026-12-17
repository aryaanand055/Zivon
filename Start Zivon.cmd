@echo off
title Starting Zivon
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ops\start-zivon.ps1"
if errorlevel 1 (
  echo.
  echo Something went wrong - see .local\start-zivon.log
  pause
)
