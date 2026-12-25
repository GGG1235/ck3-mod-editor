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

if not exist "%~dp0dist\index.html" goto :run_build
if not exist "%~dp0dist-electron\electron\main.js" goto :run_build
goto :start_app

:run_build
echo [INFO] Built output missing. Running npm run build...
call npm run build
if errorlevel 1 goto :build_failed
goto :start_app

:start_app
echo Starting CK3 Visual Mod Editor...
echo Isolated userData: %ELECTRON_USER_DATA_DIR%
call npm start
if errorlevel 1 goto :app_failed
endlocal
exit /b 0

:missing_electron
echo [ERROR] Local Electron binary not found at node_modules\electron\dist\electron.exe
echo Please run npm install inside "%~dp0" first.
pause
exit /b 1

:build_failed
set "ERR=%errorlevel%"
echo.
echo [ERROR] Build failed with code %ERR%.
pause
exit /b %ERR%

:app_failed
set "ERR=%errorlevel%"
echo.
echo [ERROR] App exited with code %ERR%.
pause
exit /b %ERR%
