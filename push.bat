@echo off
cd /d "%~dp0"
set MSG=%*
if "%MSG%"=="" set MSG=Update
rem Stamp the version shown on the home page (year.month.day-hourminute)
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy.MM.dd-HHmm"') do set BUILD=%%i
> version.js echo // Written by push.bat on every push; shown at the bottom of the home page
>> version.js echo const APP_BUILD = '%BUILD%';
git add -A
git commit -m "%MSG%"
git push
