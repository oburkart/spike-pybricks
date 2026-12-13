@echo off
cd /d "%~dp0"
set MSG=%*
if "%MSG%"=="" set MSG=Update
git add -A
git commit -m "%MSG%"
git push
