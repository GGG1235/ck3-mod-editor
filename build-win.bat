@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "npm_config_cache=%~dp0.npm-cache"
set "npm_config_fund=false"
set "npm_config_audit=false"
set "PATH=%~dp0node_modules\.bin;%PATH%"

if not exist "%~dp0node_modules" goto :missing_modules

echo Building CK3 Visual Mod Editor...
call npm run build
if errorlevel 1 goto :build_failed

echo.
echo [OK] Build complete. Run "start.bat" or "npm start" to launch the compiled app.
endlocal
exit /b 0

:missing_modules
echo [ERROR] node_modules not found. Run npm install inside "%~dp0" first.
pause
exit /b 1

:build_failed
set "ERR=%errorlevel%"
echo.
echo [ERROR] Build failed with code %ERR%.
pause
exit /b %ERR%
