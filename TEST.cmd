@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title CerePresence - Testing
where node >nul 2>&1 || (echo Instal Node.js 22 terlebih dahulu. & goto gagal)
where npm.cmd >nul 2>&1 || (echo npm tidak ditemukan. & goto gagal)
echo [1/3] Memeriksa dependensi...
if not exist "node_modules\.bin\firebase.cmd" goto instal
if not exist "node_modules\@firebase\rules-unit-testing\package.json" goto instal
if not exist "node_modules\firebase\package.json" goto instal
goto unit
:instal
echo Instal dependensi dari package-lock.json. Memerlukan internet.
call npm.cmd ci
if errorlevel 1 goto gagal
:unit
echo [2/3] Unit test...
call npm.cmd test
if errorlevel 1 goto gagal
echo [3/3] Firestore Rules Emulator - project demo-hadir-pkl...
where java >nul 2>&1 || (echo Java belum tersedia. Instal JDK 21 dan atur PATH. & goto gagal)
call npm.cmd run test:rules
if errorlevel 1 goto gagal
echo.
echo Semua tahap pengujian berhasil.
if /i not "%~1"=="--no-pause" pause
exit /b 0
:gagal
echo.
echo Pengujian gagal atau belum selesai. Jangan deploy.
if /i not "%~1"=="--no-pause" pause
exit /b 1
