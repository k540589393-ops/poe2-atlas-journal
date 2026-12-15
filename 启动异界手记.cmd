@echo off
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 or later from https://nodejs.org/ then reopen.
  pause
  exit /b 1
)
node tools\launch.cjs --open
if errorlevel 1 pause