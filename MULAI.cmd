@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title CerePresence - Web Lokal
where node >nul 2>&1 || (echo Instal Node.js 22 terlebih dahulu. & pause & exit /b 1)
echo.
echo CerePresence V8.0 - Web Lokal
echo [1] Demo aman - data simulasi, tanpa Firebase asli
echo [2] Website lokal - login dan database Firebase asli
echo [3] Keluar
choice /c 123 /n /m "Pilih mode [1/2/3]: "
if errorlevel 3 exit /b 0
if errorlevel 2 goto asli
if not errorlevel 1 exit /b 1
start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:5174'"
node preview.mjs
goto selesai
:asli
echo PERHATIAN: perubahan data pada mode ini dapat masuk ke Firebase asli.
start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:5173'"
node server.mjs
:selesai
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
