@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 x64 or later from https://nodejs.org/ first.
  goto failed
)
echo Optional PoB2 v0.28.0. Requires the existing v0.26.0 component.
if "%~1"=="" (
  echo First installation downloads about 502 MB. Existing installs refresh offline.
  node tools\setup-pob28.cjs --auto
) else (
  node tools\setup-pob28.cjs "%~1"
)
if errorlevel 1 goto failed
if "%~1"=="" pause
exit /b 0
:failed
echo Installation incomplete. See docs\POB.md for installation instructions.
if "%~1"=="" pause
exit /b 1
