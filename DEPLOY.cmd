@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title CerePresence - Test, Git Push dan Hosting
where git >nul 2>&1 || (echo Instal Git for Windows terlebih dahulu. & goto gagal)
if not exist ".git\HEAD" (echo Folder .git tidak ditemukan. Gunakan ZIP project lengkap. & goto gagal)
set "BRANCH="
for /f "delims=" %%B in ('git branch --show-current') do set "BRANCH=%%B"
if not "%BRANCH%"=="main" (echo Branch harus main. Periksa Git sebelum melanjutkan. & goto gagal)
set "ORIGIN="
for /f "delims=" %%R in ('git remote get-url origin') do set "ORIGIN=%%R"
if not "%ORIGIN%"=="https://github.com/SwanWira088/hadir-pkl-online.git" (echo Remote origin tidak sesuai project asli. & goto gagal)
echo [1/6] Menjalankan semua pengujian...
call "%~dp0TEST.cmd" --no-pause
if errorlevel 1 goto gagal
echo [2/6] Memeriksa repository GitHub...
git fetch origin main
if errorlevel 1 goto gagal
git merge-base --is-ancestor FETCH_HEAD HEAD
if errorlevel 1 (echo GitHub memiliki perubahan yang belum terintegrasi. Jangan force push. & goto gagal)
git status --short
if errorlevel 1 goto gagal
git diff --stat HEAD
if errorlevel 1 goto gagal
echo.
echo Target GitHub: origin/main
echo Target Hosting: https://cerepresence.web.app
echo Semua perubahan yang tidak diabaikan Git akan di-commit.
echo Firestore Rules dan indexes tidak akan di-deploy oleh script ini.
choice /c YN /n /m "Lanjut commit, push dan deploy Hosting? [Y/N]: "
if not "%ERRORLEVEL%"=="1" goto batal
echo [3/6] Menyiapkan Git...
git add -A
if errorlevel 1 goto gagal
git diff --cached --quiet
if errorlevel 2 goto gagal
if not errorlevel 1 goto push
echo [4/6] Commit pembaruan...
git commit -m "CerePresence Update"
if errorlevel 1 goto gagal
goto upload
:push
echo [4/6] Tidak ada perubahan baru untuk commit.
:upload
echo [5/6] Upload GitHub...
git push -u origin main
if errorlevel 1 goto gagal
echo [6/6] Deploy Firebase Hosting...
call npm.cmd run hosting
if errorlevel 1 goto gagal
echo.
echo CerePresence Update berhasil!
start "" "https://cerepresence.web.app"
pause
exit /b 0
:batal
echo Dibatalkan. Tidak ada commit, push atau deploy dari proses ini.
pause
exit /b 0
:gagal
echo.
echo Proses berhenti. Periksa pesan error di atas.
echo Jika Git push sudah berhasil tetapi Hosting gagal, commit tetap ada di GitHub.
pause
exit /b 1
