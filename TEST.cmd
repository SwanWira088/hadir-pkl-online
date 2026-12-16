@echo off
cd /d "%~dp0"
title CerePresence - Testing
call npm.cmd test
pause