@echo off
cd /d "%~dp0"
title CerePresence - Hosting
call npm.cmd run hosting
pause