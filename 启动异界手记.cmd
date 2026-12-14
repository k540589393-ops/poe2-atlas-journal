@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 or later from https://nodejs.org/ then reopen.
  pause
  exit /b 1
)
node server.cjs --open