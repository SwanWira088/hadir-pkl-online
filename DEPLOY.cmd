@echo off
cd /d "%~dp0"
title CerePresence Update

echo [1/5] Testing...
call npm.cmd test
if errorlevel 1 goto gagal

echo [2/5] Menyiapkan Git...
git add -A
if errorlevel 1 goto gagal

echo [3/5] Menyimpan pembaruan...
git diff --cached --quiet
if errorlevel 1 (
    git commit -m "CerePresence Update"
    if errorlevel 1 goto gagal
)

echo [4/5] Upload GitHub...
git push -u origin main
if errorlevel 1 goto gagal

echo [5/5] Deploy Hosting...
call npm.cmd run hosting
if errorlevel 1 goto gagal

echo.
echo CerePresence Update berhasil!
start "" "https://cerepresence.web.app"
pause
exit /b 0

:gagal
echo.
echo Proses gagal. Periksa pesan error.
pause
exit /b 1