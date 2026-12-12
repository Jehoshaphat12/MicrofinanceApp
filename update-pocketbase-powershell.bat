@echo off
setlocal
cd /d "%~dp0"
title PocketBase Schema Updater (PowerShell)

where powershell >nul 2>nul
if errorlevel 1 (
  echo.
  echo  PowerShell is required - it ships with every Windows PC.
  echo.
  pause
  exit /b 1
)

echo.
echo  PocketBase Schema Updater - Rant Services MFI
echo  ============================================
echo  Press Enter at each prompt to accept the value in [brackets].
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-pocketbase-schema.ps1" %*

echo.
pause
