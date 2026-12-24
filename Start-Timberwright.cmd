@echo off
rem Double-click to start Timberwright from this folder (developer copy). Needs Node.js 20 or newer.
rem NOTE: written for Windows 10/11 but NOT yet run on a real Windows machine. See docs/DEVELOPMENT.md.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install the current LTS version from https://nodejs.org and try again.
  echo.
  echo If you only want to USE Timberwright, open the Timberwright-v...html file instead - it needs nothing installed.
  pause
  exit /b 1
)
node scripts\start.mjs %*
if errorlevel 1 pause
