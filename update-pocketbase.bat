@echo off
setlocal
cd /d "%~dp0"
title PocketBase Schema Updater

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js is required to run this updater.
  echo  Install it from https://nodejs.org/ then double-click this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo  PocketBase Schema Updater - Rant Services MFI
echo  ============================================
echo  Press Enter at each prompt to accept the value in [brackets].
echo.

node "%~dp0update-pocketbase-schema.mjs" %*

echo.
pause
