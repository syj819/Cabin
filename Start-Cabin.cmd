@echo off
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="
set "NODE_ENV=production"
if not exist "node_modules\electron\dist\electron.exe" goto missing
if not exist "dist\electron\main.js" goto missing
start "" "node_modules\electron\dist\electron.exe" "%CD%"
exit /b
:missing
echo Run npm ci and npm run build in the Cabin directory first.
pause
exit /b 1
