@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Instal Node.js 22 terlebih dahulu. & pause & exit /b 1)
start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process http://localhost:5173"
node server.mjs
pause
