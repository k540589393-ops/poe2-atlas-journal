@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 x64 or later from https://nodejs.org/ first.
  pause
  exit /b 1
)
echo Optional PoB2 engine and WeGame converter. Download size up to 484 MB.
if not exist "engines\pob26\runtime\AtlasEngine.exe" (
  node tools\component.cjs pob "%~1"
  if errorlevel 1 goto failed
) else (
  node tools\component.cjs pob --refresh
  if errorlevel 1 goto failed
)
if not exist "engines\converter029\pob2.exe" (
  node tools\component.cjs converter "%~1"
  if errorlevel 1 goto failed
)
echo Ready. Open the Skills page in Atlas Journal.
if "%~1"=="" pause
exit /b 0
:failed
echo Installation incomplete. See docs\POB.md for offline setup instructions.
if "%~1"=="" pause
exit /b 1
