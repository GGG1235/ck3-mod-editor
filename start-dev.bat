@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "npm_config_cache=%~dp0.npm-cache"
set "npm_config_fund=false"
set "npm_config_audit=false"
set "ELECTRON_USER_DATA_DIR=%~dp0.appdata"
set "PATH=%~dp0node_modules\.bin;%PATH%"

if not exist "%~dp0node_modules\electron\dist\electron.exe" goto :missing_electron

echo Starting CK3 Visual Mod Editor (dev mode)...
echo Isolated npm cache: %npm_config_cache%
echo Isolated userData : %ELECTRON_USER_DATA_DIR%
call npm run dev
if errorlevel 1 goto :dev_failed
endlocal
exit /b 0

:missing_electron
echo [ERROR] Local Electron binary not found at node_modules\electron\dist\electron.exe
echo Please run npm install inside "%~dp0" first.
pause
exit /b 1

:dev_failed
set "ERR=%errorlevel%"
echo.
echo [ERROR] Dev server exited with code %ERR%.
pause
exit /b %ERR%
